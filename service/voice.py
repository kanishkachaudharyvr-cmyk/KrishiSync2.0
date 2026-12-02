"""Deterministic transcript resolution. Parsing never writes application state."""
import re
from typing import Literal

from pydantic import BaseModel, Field


class Command(BaseModel):
    language: Literal["en-IN", "mr-IN"]
    transcript: str = Field(min_length=1, max_length=300)


def resolve(command: Command):
    value = " ".join(command.transcript.strip().split()).rstrip(".।")
    marathi = command.language == "mr-IN"
    if value.casefold() == ("माझी शेते दाखवा" if marathi else "list my farms"):
        return {"action": "farm.list", "empty": "शेते उपलब्ध नाहीत." if marathi else "No farms registered."}
    pattern = r"शेत नोंदवा (.+?) जिल्हा (.+)" if marathi else r"create farm (.+?) in (.+)"
    match = re.fullmatch(pattern, value, re.IGNORECASE)
    if match:
        name, district = match.groups()
        if len(name) <= 120 and len(district) <= 100:
            reply = f"{name}, जिल्हा {district}. नोंदणी करायची?" if marathi else f"Register {name} in {district}?"
            return {"action": "farm.create", "entities": {"name": name, "district": district}, "reply": reply}
    return {"action": None, "reply": "वरील उदाहरण वापरा." if marathi else "Use one of the command examples above."}
