import * as cdk from "aws-cdk-lib";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as sfn from "aws-cdk-lib/aws-stepfunctions";
import * as tasks from "aws-cdk-lib/aws-stepfunctions-tasks";
import * as iam from "aws-cdk-lib/aws-iam";
import * as ssm from "aws-cdk-lib/aws-ssm";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as apigwv2integrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import { Construct } from "constructs";
import * as path from "path";

export class AmlRedTeamStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const bedrockInvokeResources = [
      `arn:aws:bedrock:*::foundation-model/*`,
      `arn:aws:bedrock:*:*:inference-profile/*`,
      `arn:aws:bedrock:*:*:application-inference-profile/*`,
    ];

    // --- S3 Bucket ---
    const bucket = new s3.Bucket(this, "AmlRedTeamBucket", {
      bucketName: `aml-redteam-${this.account}-${this.region}`,
      versioned: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      lifecycleRules: [
        {
          id: "expire-old-transactions",
          prefix: "transactions/",
          expiration: cdk.Duration.days(365),
        },
      ],
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // --- Common Lambda environment ---
    const commonEnv = {
      AWS_NODEJS_CONNECTION_REUSE_ENABLED: "1",
      S3_BUCKET_NAME: bucket.bucketName,
      BEDROCK_ATTACKER_MODEL: "anthropic.claude-3-sonnet-20240229-v1:0",
      BEDROCK_VALIDATOR_MODEL: "anthropic.claude-3-sonnet-20240229-v1:0",
      // Use stable defaults directly in Lambda environment so the stack can
      // create the matching SSM parameters during first deploy.
      SAGEMAKER_ENDPOINT_NAME: "aml-defender-endpoint",
      SAGEMAKER_PIPELINE_NAME: "aml-defender-retraining",
    };

    const backendRoot = path.resolve(process.cwd());
    const lambdaRoot = path.join(backendRoot, "lambdas");

    // --- Transaction Generator Lambda ---
    const transactionGeneratorFn = new lambdaNodejs.NodejsFunction(
      this,
      "TransactionGenerator",
      {
        entry: path.join(lambdaRoot, "transactionGenerator.ts"),
        handler: "handler",
        runtime: lambda.Runtime.NODEJS_20_X,
        architecture: lambda.Architecture.ARM_64,
        timeout: cdk.Duration.minutes(5),
        memorySize: 512,
        environment: {
          AWS_NODEJS_CONNECTION_REUSE_ENABLED: "1",
          S3_BUCKET_NAME: bucket.bucketName,
        },
        bundling: { minify: true, sourceMap: false, target: "node20" },
      }
    );
    bucket.grantPut(transactionGeneratorFn, "transactions/*");

    // --- Evaluator Lambda ---
    const evaluatorFn = new lambdaNodejs.NodejsFunction(this, "Evaluator", {
      entry: path.join(lambdaRoot, "evaluator.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      architecture: lambda.Architecture.ARM_64,
      timeout: cdk.Duration.minutes(5),
      memorySize: 256,
      environment: commonEnv,
      bundling: { minify: true, sourceMap: false, target: "node20" },
    });
    bucket.grantRead(evaluatorFn, "transactions/*");
    evaluatorFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["sagemaker:InvokeEndpoint"],
        resources: [
          `arn:aws:sagemaker:${this.region}:${this.account}:endpoint/*`,
        ],
      })
    );

    // --- Adjuster Lambda ---
    const adjusterFn = new lambdaNodejs.NodejsFunction(this, "Adjuster", {
      entry: path.join(lambdaRoot, "adjuster.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      architecture: lambda.Architecture.ARM_64,
      timeout: cdk.Duration.minutes(3),
      memorySize: 256,
      environment: commonEnv,
      bundling: { minify: true, sourceMap: false, target: "node20" },
    });
    adjusterFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel*"],
        resources: bedrockInvokeResources,
      })
    );

    // --- Regenerator Lambda ---
    const regeneratorFn = new lambdaNodejs.NodejsFunction(this, "Regenerator", {
      entry: path.join(lambdaRoot, "regenerator.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      architecture: lambda.Architecture.ARM_64,
      timeout: cdk.Duration.minutes(3),
      memorySize: 256,
      environment: commonEnv,
      bundling: { minify: true, sourceMap: false, target: "node20" },
    });
    regeneratorFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel*"],
        resources: bedrockInvokeResources,
      })
    );

    // --- Retrainer Lambda ---
    const retrainerFn = new lambdaNodejs.NodejsFunction(this, "Retrainer", {
      entry: path.join(lambdaRoot, "retrainer.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      architecture: lambda.Architecture.ARM_64,
      timeout: cdk.Duration.minutes(2),
      memorySize: 128,
      environment: commonEnv,
      bundling: { minify: true, sourceMap: false, target: "node20" },
    });
    retrainerFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["sagemaker:StartPipelineExecution"],
        resources: [
          `arn:aws:sagemaker:${this.region}:${this.account}:pipeline/*`,
        ],
      })
    );

    // --- Step Functions State Machine ---
    const lambdaRetry: sfn.RetryProps[] = [
      {
        errors: [
          "Lambda.ServiceException",
          "Lambda.AWSLambdaException",
          "Lambda.SdkClientException",
          "Lambda.TooManyRequestsException",
        ],
        interval: cdk.Duration.seconds(2),
        maxAttempts: 2,
        backoffRate: 2,
      },
    ];

    const generateTransactionsTask = new tasks.LambdaInvoke(
      this,
      "GenerateTransactions",
      {
        lambdaFunction: transactionGeneratorFn,
        outputPath: "$.Payload",
        retryOnServiceExceptions: false,
      }
    ).addRetry(lambdaRetry[0]);

    const evaluateDefenderTask = new tasks.LambdaInvoke(
      this,
      "EvaluateDefender",
      {
        lambdaFunction: evaluatorFn,
        outputPath: "$.Payload",
        retryOnServiceExceptions: false,
      }
    ).addRetry(lambdaRetry[0]);

    const minorAdjustTask = new tasks.LambdaInvoke(this, "MinorAdjust", {
      lambdaFunction: adjusterFn,
      outputPath: "$.Payload",
      retryOnServiceExceptions: false,
    }).addRetry(lambdaRetry[0]);

    const bigShiftTask = new tasks.LambdaInvoke(this, "BigShift", {
      lambdaFunction: regeneratorFn,
      outputPath: "$.Payload",
      retryOnServiceExceptions: false,
    }).addRetry(lambdaRetry[0]);

    const retrainDefenderTask = new tasks.LambdaInvoke(
      this,
      "RetrainDefender",
      {
        lambdaFunction: retrainerFn,
        outputPath: "$.Payload",
        retryOnServiceExceptions: false,
      }
    ).addRetry(lambdaRetry[0]);

    const roundSucceed = new sfn.Succeed(this, "RoundComplete");

    const checkVerdictChoice = new sfn.Choice(this, "CheckVerdict")
      .when(
        sfn.Condition.stringEquals("$.verdict", "BYPASSED"),
        retrainDefenderTask
      )
      .when(
        sfn.Condition.and(
          sfn.Condition.stringEquals("$.verdict", "FLAGGED"),
          sfn.Condition.numberLessThan("$.attempts", 3)
        ),
        minorAdjustTask
      )
      .otherwise(bigShiftTask);

    // Wire the chain
    retrainDefenderTask.next(roundSucceed);
    bigShiftTask.next(roundSucceed);
    // Minor adjust loops back to generate transactions
    minorAdjustTask.next(generateTransactionsTask);

    const definition = generateTransactionsTask
      .next(evaluateDefenderTask)
      .next(checkVerdictChoice);

    const stateMachine = new sfn.StateMachine(
      this,
      "AmlRedTeamStateMachine",
      {
        definitionBody: sfn.DefinitionBody.fromChainable(definition),
        timeout: cdk.Duration.hours(4),
        tracingEnabled: true,
      }
    );

    // --- API Lambda (Express via serverless-http) ---
    const apiLambda = new lambdaNodejs.NodejsFunction(this, "ApiLambda", {
      entry: path.join(backendRoot, "src/handler.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      architecture: lambda.Architecture.ARM_64,
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: {
        ...commonEnv,
        STEP_FUNCTIONS_ARN: stateMachine.stateMachineArn,
        TRANSACTION_LAMBDA_NAME: transactionGeneratorFn.functionName,
        NODE_ENV: "production",
      },
      bundling: {
        minify: true,
        sourceMap: false,
        target: "node20",
      },
    });

    // Grant API Lambda all required permissions
    bucket.grantReadWrite(apiLambda);
    stateMachine.grantStartExecution(apiLambda);
    stateMachine.grantRead(apiLambda);
    transactionGeneratorFn.grantInvoke(apiLambda);
    apiLambda.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel*"],
        resources: bedrockInvokeResources,
      })
    );
    apiLambda.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["sagemaker:InvokeEndpoint"],
        resources: [
          `arn:aws:sagemaker:${this.region}:${this.account}:endpoint/*`,
        ],
      })
    );
    apiLambda.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["sagemaker:StartPipelineExecution"],
        resources: [
          `arn:aws:sagemaker:${this.region}:${this.account}:pipeline/*`,
        ],
      })
    );

    // --- HTTP API v2 ---
    const httpApi = new apigwv2.HttpApi(this, "AmlHttpApi", {
      apiName: "aml-redteam-api",
      corsPreflight: {
        allowOrigins: ["*"],
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.PUT,
          apigwv2.CorsHttpMethod.DELETE,
          apigwv2.CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: ["Content-Type", "Authorization"],
      },
    });

    httpApi.addRoutes({
      path: "/{proxy+}",
      methods: [apigwv2.HttpMethod.ANY],
      integration: new apigwv2integrations.HttpLambdaIntegration(
        "ApiIntegration",
        apiLambda
      ),
    });

    // --- Frontend hosting (S3 + CloudFront) ---
    const frontendBucket = new s3.Bucket(this, "DualMindFrontendBucket", {
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const frontendOutDir = path.join(backendRoot, "../DualMind/out");
    const apiOriginDomain = cdk.Fn.join("", [
      httpApi.apiId,
      ".execute-api.",
      this.region,
      ".",
      cdk.Aws.URL_SUFFIX,
    ]);

    const spaRewriteFunction = new cloudfront.Function(
      this,
      "DualMindSpaRewriteFunction",
      {
        code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var request = event.request;
  var uri = request.uri;

  if (uri === "/") {
    request.uri = "/index.html";
    return request;
  }

  if (uri.endsWith("/")) {
    request.uri = uri + "index.html";
    return request;
  }

  if (!uri.includes(".")) {
    request.uri = uri + "/index.html";
  }

  return request;
}
        `.trim()),
      }
    );

    const frontendDistribution = new cloudfront.Distribution(
      this,
      "DualMindFrontendDistribution",
      {
        defaultRootObject: "index.html",
        defaultBehavior: {
          origin: origins.S3BucketOrigin.withOriginAccessControl(frontendBucket),
          viewerProtocolPolicy:
            cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          compress: true,
          functionAssociations: [
            {
              function: spaRewriteFunction,
              eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
            },
          ],
        },
        additionalBehaviors: {
          "api/*": {
            origin: new origins.HttpOrigin(apiOriginDomain, {
              protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
            }),
            viewerProtocolPolicy:
              cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
            allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
            cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
            originRequestPolicy:
              cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
            compress: true,
          },
          health: {
            origin: new origins.HttpOrigin(apiOriginDomain, {
              protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
            }),
            viewerProtocolPolicy:
              cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
            allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
            cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
            originRequestPolicy:
              cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
            compress: true,
          },
        },
        errorResponses: [
          {
            httpStatus: 403,
            responseHttpStatus: 404,
            responsePagePath: "/404.html",
            ttl: cdk.Duration.minutes(5),
          },
          {
            httpStatus: 404,
            responseHttpStatus: 404,
            responsePagePath: "/404.html",
            ttl: cdk.Duration.minutes(5),
          },
        ],
      }
    );

    new s3deploy.BucketDeployment(this, "DualMindFrontendDeployment", {
      sources: [s3deploy.Source.asset(frontendOutDir)],
      destinationBucket: frontendBucket,
      distribution: frontendDistribution,
      distributionPaths: ["/*"],
      prune: true,
    });

    // --- SSM Parameters ---
    new ssm.StringParameter(this, "SsmEndpointName", {
      parameterName: "/aml-redteam/sagemaker-endpoint-name",
      stringValue: "aml-defender-endpoint",
      description: "SageMaker endpoint name for AML defender model",
    });

    new ssm.StringParameter(this, "SsmPipelineName", {
      parameterName: "/aml-redteam/sagemaker-pipeline-name",
      stringValue: "aml-defender-retraining",
      description: "SageMaker Pipeline name for AML defender retraining",
    });

    new ssm.StringParameter(this, "SsmAttackerModel", {
      parameterName: "/aml-redteam/bedrock-attacker-model",
      stringValue: "anthropic.claude-3-sonnet-20240229-v1:0",
      description: "Bedrock model ID for attacker LLM",
    });

    new ssm.StringParameter(this, "SsmValidatorModel", {
      parameterName: "/aml-redteam/bedrock-validator-model",
      stringValue: "anthropic.claude-3-sonnet-20240229-v1:0",
      description: "Bedrock model ID for validator LLM",
    });

    // --- Outputs ---
    new cdk.CfnOutput(this, "ApiEndpoint", {
      value: httpApi.apiEndpoint,
      description: "AML Red Team API endpoint",
    });

    new cdk.CfnOutput(this, "BucketName", {
      value: bucket.bucketName,
      description: "S3 bucket for strategies and transactions",
    });

    new cdk.CfnOutput(this, "StateMachineArn", {
      value: stateMachine.stateMachineArn,
      description: "Step Functions state machine ARN",
    });

    new cdk.CfnOutput(this, "TransactionGeneratorArn", {
      value: transactionGeneratorFn.functionArn,
      description: "Transaction generator Lambda ARN",
    });

    new cdk.CfnOutput(this, "FrontendBucketName", {
      value: frontendBucket.bucketName,
      description: "S3 bucket for the DualMind frontend export",
    });

    new cdk.CfnOutput(this, "FrontendDistributionId", {
      value: frontendDistribution.distributionId,
      description: "CloudFront distribution ID for the DualMind frontend",
    });

    new cdk.CfnOutput(this, "FrontendUrl", {
      value: `https://${frontendDistribution.distributionDomainName}`,
      description: "Public CloudFront URL for the DualMind frontend",
    });
  }
}
