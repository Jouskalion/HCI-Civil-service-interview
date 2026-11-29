"""Equal-weight scoring rules used by validation and archived results."""

import math

from server.config import DIMENSIONS
from server.validation import require


def validate_values(values):
    require(
        isinstance(values, list) and len(values) == len(DIMENSIONS)
        and all(value is None or (type(value) in (int, float)
                and 0 <= value <= 100 and math.isfinite(value)) for value in values),
        f"{len(DIMENSIONS)} 个评分项须为 0 至 100 分或留空",
    )


def score_summary(ballots):
    if not ballots:
        return {"total": None, "dimensions": []}
    # Use the stored ballots' width so historical results retain their original rubric.
    count = len(ballots)
    return {
        "total": round(sum(sum(ballot) / len(ballot) for ballot in ballots) / count, 2),
        "dimensions": [round(sum(column) / count, 2) for column in zip(*ballots, strict=True)],
    }
