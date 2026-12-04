import json
import sys
from types import SimpleNamespace

from app.api.v1.routes.ai import PipelineError, transcribe_local


def main():
    model, language = sys.argv[1:]
    try:
        result = transcribe_local(sys.stdin.buffer.read(), language, SimpleNamespace(whisper_model=model))
    except PipelineError as error:
        result = {"error": str(error)}
    sys.stdout.write(json.dumps(result, ensure_ascii=True))


if __name__ == "__main__":
    main()

