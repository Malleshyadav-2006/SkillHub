import subprocess


def run_build(cmd: str) -> int:
    subprocess.run("pip install build", shell=True, check=False)
    result = subprocess.run(cmd, shell=True, check=False)
    return result.returncode
