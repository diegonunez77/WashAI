"""
OpenClaw Skill Loader

Each platform feature is defined as a SKILL.md file — portable, version-controlled,
and injectable into the agent's context at runtime. The skill loader reads these
files and composes them into the system prompt based on the detected intent.
"""

import os
from pathlib import Path

SKILLS_DIR = Path(__file__).parent.parent / "skills"


def load_skill(skill_name: str) -> str | None:
    """Load a single skill file by name (e.g. 'booking-assistant')."""
    path = SKILLS_DIR / f"{skill_name}.md"
    if path.exists():
        return path.read_text()
    return None


def load_all_skills() -> dict[str, str]:
    """Load every SKILL.md in the skills directory. Returns {name: content}."""
    skills = {}
    if not SKILLS_DIR.exists():
        return skills
    for f in SKILLS_DIR.glob("*.md"):
        skills[f.stem] = f.read_text()
    return skills


def compose_system_prompt(active_skills: list[str] | None = None) -> str:
    """
    Build the full system prompt by loading the core system skill
    and optionally layering in additional skill definitions.

    If active_skills is None, all skills are included (the agent is
    omniscient). For cheaper heartbeat queries, pass a subset.
    """
    system = load_skill("system") or ""

    if active_skills is None:
        skills = load_all_skills()
        skill_names = [k for k in skills if k != "system"]
    else:
        skill_names = active_skills

    skill_blocks = []
    for name in skill_names:
        content = load_skill(name)
        if content:
            skill_blocks.append(f"## Skill: {name}\n\n{content}")

    if skill_blocks:
        skills_section = "\n\n---\n\n".join(skill_blocks)
        system += f"\n\n# ACTIVE SKILLS\n\n{skills_section}"

    return system
