from pathlib import Path
import subprocess


def test_running_launcher_survives_file_change(tmp_path):
    root = Path(__file__).resolve().parents[1]
    source = (root / "start.bat").read_bytes()
    assert source.count(b"\r\n") == source.count(b"\n") > 0
    assert not source.startswith(b"\xef\xbb\xbf")
    # Use the project venv with a stand-in that waits for the file edit.
    batch = tmp_path / "launch.bat"
    stub = b'-c "print(123, flush=True);input()"'
    code = source.replace(b'cd /d "%~dp0"', b'rem stay in project')
    code = code.replace(b'server.py --open', stub)
    assert stub in code
    batch.write_bytes(code)
    with subprocess.Popen(["cmd.exe", "/d", "/c", str(batch)], cwd=root,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT) as proc:
        assert proc.stdout.readline().strip() == b"123"
        batch.write_bytes(code.replace(stub, stub + b" --open"))
        output, _ = proc.communicate(b"\r\n", timeout=10)
        assert proc.returncode == 0 and not output.strip(), output
