import { NextRequest, NextResponse } from "next/server";
import { AGENT_SKILLS, agentSkillPath } from "@/lib/agentSkills";

export function GET(request: NextRequest) {
  const base = new URL(request.url).origin;

  const index = {
    $schema:
      "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills: AGENT_SKILLS.map((skill) => ({
      name: skill.name,
      type: "skill-md",
      description: skill.description,
      url: `${base}${agentSkillPath(skill.name)}`,
      digest: skill.digest,
    })),
  };

  return NextResponse.json(index);
}
