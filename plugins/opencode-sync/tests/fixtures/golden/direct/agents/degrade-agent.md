---
name: degrade-agent
description: Golden fixture agent that exercises tool degradation and an unmapped model.
model: my-custom-model
temperature: 0.2
tools:
  - Read
  - TaskCreate
  - AskUserQuestion
  - mcp__golden__lookup
  - Skill
---

You are the degradation fixture agent.
