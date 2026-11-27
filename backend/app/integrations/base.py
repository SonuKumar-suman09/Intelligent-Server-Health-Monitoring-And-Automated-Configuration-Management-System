from dataclasses import dataclass, field
import subprocess
from typing import Any


@dataclass
class IntegrationResult:
    """Standardized response envelope for infrastructure integrations."""

    name: str
    status: str  # "connected" | "auth_required" | "not_connected" | "error"
    read_only: bool = True
    message: str = ""
    data: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "status": self.status,
            "read_only": self.read_only,
            "message": self.message,
            "data": self.data,
        }


def run_readonly_command(args: list[str], timeout: int = 8) -> tuple[int, str, str]:
    """Execute a read-only CLI command safely with timeout."""
    try:
        proc = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        return proc.returncode, proc.stdout, proc.stderr
    except FileNotFoundError:
        return 127, "", f"Command not found: {args[0]}"
    except subprocess.TimeoutExpired:
        return 124, "", f"Command timed out after {timeout}s"
    except OSError as exc:
        return 1, "", str(exc)
