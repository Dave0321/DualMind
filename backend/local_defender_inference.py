import json
import os
import sys

from inference import model_fn, predict_fn


def main():
    payload = json.load(sys.stdin)
    loaded_model = model_fn(os.path.dirname(__file__))
    result = predict_fn(payload, loaded_model)
    json.dump(result, sys.stdout)


if __name__ == "__main__":
    main()
