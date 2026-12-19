"""Download only the four files needed for offline German dictation."""
import hashlib
import subprocess
from pathlib import Path

MODEL = Path(__file__).resolve().parent / "speech-model"
REVISION = "536b0662742c02347bc0e980a01041f333bce120"
BASE = f"https://huggingface.co/Systran/faster-whisper-small/resolve/{REVISION}"
FILES = {
    "config.json": "B55496AC7940A7AE47D2C01EAB40EDFD8701FEEC1229D9CCE3B40014383FB828",
    "tokenizer.json": "FB7B63191E9BB045082C79FD742A3106A12C99513AB30DF4A0D47FA6CB6FD0AB",
    "vocabulary.txt": "34CE3FE1C5041027B3F8D42912270993F986DBC4BB34CF27F951E34A1E453913",
    "model.bin": "3E305921506D8872816023E4C273E75D2419FB89B24DA97B4FE7BCE14170D671",
}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest().upper()


def install():
    MODEL.mkdir(exist_ok=True)
    for name, expected in FILES.items():
        dest = MODEL / name
        if dest.exists() and digest(dest) == expected:
            continue
        temp = MODEL / (name + ".part")
        print(f"Lade {name} von Hugging Face ...", flush=True)
        subprocess.run(["curl.exe", "-q", "--fail", "--location", "--proto", "=https",
                        "--progress-bar", "--retry", "2", "-o", str(temp), f"{BASE}/{name}"],
                       check=True)
        if digest(temp) != expected:
            raise RuntimeError(f"SHA-256 stimmt nicht: {name}")
        temp.replace(dest)
    print("Alle vier Dateien geprueft.")


if __name__ == "__main__":
    install()
