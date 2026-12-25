# Golden test fixture ONLY (never executed). Payload decodes to harmless print statement.
import base64

PAYLOAD = "cHJpbnQoJ2hlbGxvIGZyb20gZ29sZGVuIGZpeHR1cmUnKQ=="


def run() -> None:
    exec(base64.b64decode(PAYLOAD).decode("utf-8"))
