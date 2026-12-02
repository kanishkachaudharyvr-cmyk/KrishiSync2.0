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
    if value.casefold() == ("शेताची नोंद दाखवा" if marathi else "show farm timeline"):
        return {"action": "twin.timeline"}
    price = re.fullmatch(r"भाव (.+?) बाजार (.+?) दिवस (7|14|30)" if marathi else r"price (.+?) at (.+?) in (7|14|30) days", value, re.I)
    if price:
        crop,market,horizon=price.groups()
        return {"action":"market.predict_price","entities":{"crop":crop,"market":market,"horizon":horizon}}
    simulation = re.fullmatch(r"अंदाज (\d+) ते (\d+) किलो (.+?) बाजार (.+?) दिवस (7|14|30)" if marathi else r"simulate (\d+) to (\d+) kg (.+?) at (.+?) in (7|14|30) days",value,re.I)
    if simulation:
        low,high,crop,market,horizon=simulation.groups()
        return {"action":"twin.run_simulation","entities":{"low_kg":low,"high_kg":high,"crop":crop,"market":market,"horizon":horizon}}
    crop = re.fullmatch(r"पीक नोंदवा (.+) दिनांक ([0-9-]+)" if marathi else r"record crop (.+) on ([0-9-]+)", value, re.I)
    expense = re.fullmatch(r"खर्च (\d+) रुपये (.+) दिनांक ([0-9-]+)" if marathi else r"record expense (\d+) rupees (.+) on ([0-9-]+)", value, re.I)
    if crop or expense:
        action = "crop.create_cycle" if crop else "expense.record"
        item, day = crop.groups() if crop else expense.groups()[1:]
        entities = {"kind": action, "description":item, "observed_on":day}
        if expense:
            entities["amount_paise"] = int(expense.group(1)) * 100
        return {"action":action, "entities":entities, "reply":value}
    pattern = r"शेत नोंदवा (.+?) जिल्हा (.+)" if marathi else r"create farm (.+?) in (.+)"
    match = re.fullmatch(pattern, value, re.IGNORECASE)
    if match:
        name, district = match.groups()
        if len(name) <= 120 and len(district) <= 100:
            reply = f"{name}, जिल्हा {district}. नोंदणी करायची?" if marathi else f"Register {name} in {district}?"
            return {"action": "farm.create", "entities": {"name": name, "district": district}, "reply": reply}
    return {"action": None, "reply": "वरील उदाहरण वापरा." if marathi else "Use one of the command examples above."}
