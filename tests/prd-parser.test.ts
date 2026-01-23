import { test, expect, describe } from "bun:test";
import { parsePRD } from "../src/prd-parser";

describe("PRD Parser", () => {
  test("parses empty PRD", () => {
    const result = parsePRD("");
    expect(result.totalTasks).toBe(0);
    expect(result.completedTasks).toBe(0);
    expect(result.phases).toHaveLength(0);
    expect(result.recentCompletions).toHaveLength(0);
  });

  test("parses single phase with tasks", () => {
    const content = `
### Phase 1: Setup

- [ ] Task 1
- [x] Task 2
- [ ] Task 3
`;
    const result = parsePRD(content);
    expect(result.totalTasks).toBe(3);
    expect(result.completedTasks).toBe(1);
    expect(result.phases).toHaveLength(1);
    expect(result.phases[0]).toBeDefined();
    expect(result.phases[0]!.name).toBe("Phase 1: Setup");
    expect(result.phases[0]!.total).toBe(3);
    expect(result.phases[0]!.completed).toBe(1);
  });

  test("parses multiple phases", () => {
    const content = `
### Phase 1: Setup

- [x] Task 1
- [x] Task 2

### Phase 2: Implementation

- [x] Task 3
- [ ] Task 4
- [ ] Task 5
`;
    const result = parsePRD(content);
    expect(result.totalTasks).toBe(5);
    expect(result.completedTasks).toBe(3);
    expect(result.phases).toHaveLength(2);
    
    expect(result.phases[0]).toBeDefined();
    expect(result.phases[0]!.name).toBe("Phase 1: Setup");
    expect(result.phases[0]!.total).toBe(2);
    expect(result.phases[0]!.completed).toBe(2);
    
    expect(result.phases[1]).toBeDefined();
    expect(result.phases[1]!.name).toBe("Phase 2: Implementation");
    expect(result.phases[1]!.total).toBe(3);
    expect(result.phases[1]!.completed).toBe(1);
  });

  test("tracks recent completions", () => {
    const content = `
### Phase 1: Setup

- [x] First completed task
- [x] Second completed task
- [ ] Incomplete task
`;
    const result = parsePRD(content);
    expect(result.recentCompletions).toHaveLength(2);
    expect(result.recentCompletions[0]).toBe("✓ Second completed task");
    expect(result.recentCompletions[1]).toBe("✓ First completed task");
  });

  test("limits recent completions", () => {
    const tasks = Array.from({ length: 15 }, (_, i) => `- [x] Task ${i + 1}`).join("\n");
    const content = `### Phase 1: Test\n\n${tasks}`;
    
    const result = parsePRD(content, 5);
    expect(result.recentCompletions).toHaveLength(5);
  });

  test("handles tasks without phases", () => {
    const content = `
- [x] Task 1
- [ ] Task 2
`;
    const result = parsePRD(content);
    expect(result.totalTasks).toBe(2);
    expect(result.completedTasks).toBe(1);
  });

  test("ignores non-task checkboxes", () => {
    const content = `
### Phase 1: Setup

- [x] Valid task
- This is not a task
- [x] Another valid task
Some random text
`;
    const result = parsePRD(content);
    expect(result.totalTasks).toBe(2);
    expect(result.completedTasks).toBe(2);
  });
});
