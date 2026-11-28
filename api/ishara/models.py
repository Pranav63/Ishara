from __future__ import annotations

from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .places import PLACES

Domain = Literal["medical", "legal", "government", "education", "other"]
RequestStatus = Literal["parsing", "reviewing", "dispatching", "confirmed", "replanning", "escalated", "completed"]


class ArchiveIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    archived: bool = Field(strict=True)


class ArchiveManyIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_ids: list[Annotated[str, Field(min_length=1, max_length=128)]] = Field(min_length=1, max_length=100)


class Appointment(BaseModel):
    entity: str
    area: str
    starts_at: float  # epoch seconds
    duration_min: int = 45
    domain: Domain = "other"
    language: str = "UAE Sign Language"
    notes: str = ""
    assumed: list = Field(default_factory=list)  # fields the agent had to guess
    source: Literal["llm", "rules"] = "rules"
    attendee: str = ""  # booked for someone else: who the interpreter meets
    relation: str = ""
    with_booker: bool = False
    series_id: str = ""  # repeat visits share a series
    series_index: int = 0
    series_total: int = 0


class RequestIn(BaseModel):
    text: str = Field(min_length=8, max_length=4000)
    requester_name: str = Field(default="", max_length=60)


class PreviewIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class CompleteIn(BaseModel):
    notes: str = Field(default="", max_length=2000)


class ArrivalIn(BaseModel):
    minutes: int = Field(ge=0, le=240, strict=True)


class ApprovalIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    entity: str = Field(min_length=2, max_length=120)
    area: str
    starts_at: float = Field(gt=0, allow_inf_nan=False)
    duration_min: int = Field(ge=5, le=480, strict=True)
    domain: Domain
    language: Literal["UAE Sign Language", "ASL", "International Sign"]
    attendee: str = Field(default="", max_length=60)
    relation: Literal["", "child", "parent", "spouse", "relative", "friend", "other"] = ""
    with_booker: bool = False


class ReviewIn(ApprovalIn):
    """What the review form sends: the approved details plus the name, now asked for here."""
    requester_name: Optional[str] = Field(default=None, max_length=60)
    repeat_every_days: Optional[Literal[7, 14]] = None
    repeat_count: int = Field(default=1, ge=1, le=12)

    @field_validator("area")
    @classmethod
    def known_area(cls, value: str) -> str:
        if value not in PLACES:
            raise ValueError("Choose a supported area in the UAE.")
        return value


class GoogleSignInIn(BaseModel):
    credential: str = Field(min_length=20, max_length=4096)
    role: Literal["requester", "interpreter", "coordinator"]


class ResidentIn(BaseModel):
    """A requester's details. A name, and at least one way to reach them."""
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=2, max_length=60)
    email: Optional[str] = Field(default=None, max_length=120, pattern=r"^$|^[^@\s]+@[^@\s]+\.[^@\s]+$")
    phone: Optional[str] = Field(default=None, max_length=20, pattern=r"^$|^\+?[0-9 ()-]{7,20}$")

    @model_validator(mode="after")
    def reachable(self):
        self.email = (self.email or "").lower() or None
        self.phone = self.phone or None
        if not (self.email or self.phone):
            raise ValueError("Add a mobile number or an email so a coordinator can reach you.")
        return self


class ProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=2, max_length=60)
    languages: list[Literal["UAE Sign Language", "ASL", "International Sign"]] = Field(min_length=1, max_length=3)
    domains: list[Domain] = Field(min_length=1, max_length=5)
    certified: bool
    area: str


class OperatorLoginIn(BaseModel):
    key: str = Field(min_length=1, max_length=4096)


class AcknowledgeIn(BaseModel):
    note: str = Field(default="", max_length=1000)
