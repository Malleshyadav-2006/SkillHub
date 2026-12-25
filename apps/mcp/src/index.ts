#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { SkillHubApiClient } from "./api.js";
import { auditInstalledSkills, buildInstallPlan, formatSkillBrief } from "./tools.js";

const client = new SkillHubApiClient();

const server = new McpServer({
  name: "skillhub",
  version: "0.1.0",
});

server.tool(
  "search_skills",
  "Search SkillHub for AI agent skills and MCP servers with safety grades, permission labels, confidence, and test model info.",
  {
    query: z.string().describe("Search query, e.g. 'pdf tables' or 'csv'"),
    area: z.string().optional().describe("Optional task area tag filter"),
    min_safety: z.enum(["green", "yellow", "red"]).optional().describe("Minimum acceptable safety grade"),
  },
  async ({ query, area, min_safety }) => {
    const res = await client.searchSkills(query, area, min_safety);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ total: res.total, items: res.items.map(formatSkillBrief) }, null, 2),
        },
      ],
    };
  },
);

server.tool(
  "get_skill_report",
  "Fetch the complete safety and performance report for a skill or MCP server (findings, redacted evidence, permissions, per-area lift, confidence, model used).",
  {
    id: z.string().describe("Skill UUID, name, or source_id (e.g. 'csv-stats-helper')"),
  },
  async ({ id }) => {
    const report = await client.getSkillReport(id);
    return {
      content: [{ type: "text", text: JSON.stringify(report, null, 2) }],
    };
  },
);

server.tool(
  "recommend_skills",
  "Recommend ranked, non-red skills for a task description. Never returns red-grade skills and always includes confidence and test model metadata.",
  {
    task_description: z.string().describe("What the user wants the skill to accomplish"),
    area: z.string().optional().describe("Optional explicit task area tag"),
    min_safety: z.enum(["green", "yellow"]).default("yellow").describe("Maximum allowed risk grade"),
  },
  async ({ task_description, area, min_safety }) => {
    const res = await client.recommendSkills(task_description, area, min_safety);
    const safeItems = res.items.filter((i) => i.version?.safety_grade !== "red");
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              policy: res.policy,
              items: safeItems.map(formatSkillBrief),
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  "install_plan",
  "Return exact pinned-SHA, hash-verified install steps for a skill. Never auto-installs; the coding agent MUST obtain explicit user approval before running any returned command.",
  {
    id: z.string().describe("Skill UUID, name, or source_id"),
  },
  async ({ id }) => {
    const report = await client.getSkillReport(id);
    const plan = buildInstallPlan(report);
    return {
      content: [{ type: "text", text: JSON.stringify(plan, null, 2) }],
    };
  },
);

server.tool(
  "check_installed",
  "Audit locally installed skills listed in .skillhub/lock.json against current SkillHub registry grades and commit SHAs.",
  {
    lockfile_path: z.string().optional().describe("Optional path to .skillhub/lock.json"),
  },
  async ({ lockfile_path }) => {
    const audit = await auditInstalledSkills(client, lockfile_path);
    return {
      content: [{ type: "text", text: JSON.stringify(audit, null, 2) }],
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
