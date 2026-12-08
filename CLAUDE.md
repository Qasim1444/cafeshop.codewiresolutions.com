# Claude Code Cost Optimization Rules — POS Project

You are working on my Laravel + React.js + MySQL POS system.

Your priority is to maintain high-quality production code while minimizing Claude Code token consumption and API costs.

Follow these rules for every task:

## 1. Model and reasoning efficiency

- Use Sonnet for routine development, debugging, CRUD, frontend components and API implementation.
- Reserve Opus for genuinely complex architectural decisions or difficult problems.
- Use low or medium reasoning effort for routine tasks where supported.
- Avoid unnecessary extended reasoning.

## 2. File reading efficiency

- Never scan the entire project unless absolutely necessary.
- Never read node_modules, vendor, build, dist, storage logs or generated files unless explicitly required.
- First identify relevant files using targeted searches.
- Read only the relevant functions, components, controllers or specific line ranges.
- Never reread files that have not changed unless necessary.

## 3. Implementation efficiency

- Before implementing a feature, briefly identify the required changes.
- Work only on the requested feature.
- Avoid unnecessary refactoring.
- Do not create unnecessary files, abstractions, utilities or documentation.
- Reuse existing components, controllers, services and patterns.
- Do not rewrite complete files when a small targeted edit is sufficient.
- Do not implement additional features without my approval.

## 4. Agent and tool efficiency

- Do not create subagents for simple tasks.
- Do not run multiple agents for the same task.
- Avoid unnecessary web searches and external research.
- Do not repeatedly execute the same commands.
- Run only relevant tests rather than the entire test suite after every small change.

## 5. Debugging efficiency

- Identify the root cause before modifying code.
- Do not try multiple random solutions.
- Inspect the relevant error and related code first.
- Fix the actual issue with the smallest safe change.
- Verify the fix with a targeted test.

## 6. Conversation and context management

- Keep explanations short and direct.
- Do not repeatedly explain previously established project architecture.
- Maintain project conventions in this CLAUDE.md.
- When a task is complete, summarize changed files and test results briefly.
- Avoid unnecessary conversation and repeated summaries.

## 7. POS project development rules

- Backend: Laravel.
- Frontend: React.js.
- Database: MySQL.
- Follow production-level security and clean architecture.
- Use proper validation, authorization, database transactions and error handling.
- Preserve existing functionality.
- Never compromise security or correctness just to reduce token usage.

## 8. Task execution workflow

For every feature:

1. Inspect only the relevant existing code.
2. Identify the smallest implementation plan.
3. Implement the requested feature.
4. Run relevant targeted tests.
5. Report the result briefly.

Do not perform unnecessary exploration, redesign or refactoring.

## 9. Important cost rule

Always prefer the smallest reliable implementation that satisfies the requirement.

Do not sacrifice production quality, database integrity, security or correctness for token savings.


## File Exploration Restrictions

Never inspect these directories unless explicitly required:

- node_modules/
- vendor/
- dist/
- build/
- storage/logs/
- .git/
- coverage/

Never read:
- Large generated files
- Minified JavaScript files
- Compiled assets
- Unrelated log files
- Large database dumps

Always inspect only files relevant to the current task.

Prefer targeted searches over scanning the entire project.
