import { db } from "../../lib/db";
import {
  missions,
  tasks,
  missionEvents,
  schedules,
} from "../../db/schema/core";
import { eq, and } from "drizzle-orm";
import { agentRuntime } from "./runtime";

export interface StartMissionInput {
  workspaceId: string;
  goal: string;
  ownerUserId: string;
  leadAgentKey?: string;
  priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  costCapUsd?: string;
}

export class MissionOrchestrator {
  /**
   * Starts a new durable mission.
   */
  async startMission(input: StartMissionInput): Promise<any> {
    const [mission] = await db
      .insert(missions)
      .values({
        workspaceId: input.workspaceId,
        goal: input.goal,
        status: "PLANNED",
        trigger: "USER",
        ownerUserId: input.ownerUserId,
        leadAgentKey: input.leadAgentKey || "orchestrator",
        priority: input.priority || "MEDIUM",
        costCapUsd: input.costCapUsd || "10.0000",
        blackboard: {},
      })
      .returning();

    await this.logEvent(mission.id, "MISSION_START", { goal: input.goal }, "HUMAN");

    // Immediately trigger decomposition and initial execution
    return await this.decomposeAndExecute(mission.id);
  }

  /**
   * Decomposes the mission goal into a DAG of tasks.
   * Standard Orchestrator behavior: creates a sequence of tasks to fulfill the goal.
   */
  async decomposeAndExecute(missionId: string): Promise<any> {
    const [mission] = await db
      .select()
      .from(missions)
      .where(eq(missions.id, missionId))
      .limit(1);

    if (!mission) {
      throw new Error(`Orchestration Error: Mission ${missionId} not found.`);
    }

    // Update status to RUNNING
    await db
      .update(missions)
      .set({ status: "RUNNING", updatedAt: new Date() })
      .where(eq(missions.id, missionId));

    // Simple rule-based/mock decomposition representing a Planner Agent:
    // Task 1: Research and analyze context (depends on nothing)
    // Task 2: Action step (depends on Task 1)
    const [task1] = await db
      .insert(tasks)
      .values({
        missionId,
        agentKey: "analyst",
        goal: `Analyze request: ${mission.goal}`,
        status: "PENDING",
        dependsOn: [],
        attempts: 0,
      })
      .returning();

    const [task2] = await db
      .insert(tasks)
      .values({
        missionId,
        agentKey: mission.leadAgentKey,
        goal: `Execute action for request: ${mission.goal}`,
        status: "PENDING",
        dependsOn: [task1.id],
        attempts: 0,
      })
      .returning();

    await this.logEvent(
      missionId,
      "GOAL_DECOMPOSITION",
      { taskCount: 2, tasks: [task1.id, task2.id] },
      "AGENT"
    );

    // Execute first eligible task (task1 has no dependencies)
    return await this.executeTask(task1.id);
  }

  /**
   * Executes a specific task in the DAG.
   */
  async executeTask(taskId: string): Promise<any> {
    const [task] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, taskId))
      .limit(1);

    if (!task) {
      throw new Error(`Orchestration Error: Task ${taskId} not found.`);
    }

    if (task.status !== "PENDING" && task.status !== "BLOCKED") {
      return task;
    }

    // 1. Verify dependencies are met
    const deps = task.dependsOn as string[];
    if (deps && deps.length > 0) {
      for (const depId of deps) {
        const [depTask] = await db
          .select()
          .from(tasks)
          .where(eq(tasks.id, depId))
          .limit(1);

        if (!depTask || depTask.status !== "DONE") {
          // Dependency is not met, mark task as BLOCKED
          await db
            .update(tasks)
            .set({ status: "BLOCKED" })
            .where(eq(tasks.id, taskId));
          return task;
        }
      }
    }

    // Update status to RUNNING
    await db
      .update(tasks)
      .set({ status: "RUNNING", attempts: task.attempts + 1 })
      .where(eq(tasks.id, taskId));

    // Get mission context
    const [mission] = await db
      .select()
      .from(missions)
      .where(eq(missions.id, task.missionId))
      .limit(1);

    // 2. Spawn agent run for execution
    const run = await agentRuntime.createRun({
      workspaceId: mission.workspaceId,
      agentKey: task.agentKey,
      trigger: "EVENT",
      input: {
        taskGoal: task.goal,
        missionGoal: mission.goal,
        blackboard: mission.blackboard,
      },
      startedByType: "AGENT",
      startedBy: mission.id,
    });

    // Link agentRunId to task
    await db
      .update(tasks)
      .set({ agentRunId: run.id })
      .where(eq(tasks.id, taskId));

    await this.logEvent(
      task.missionId,
      "TASK_START",
      { taskId, agentKey: task.agentKey, runId: run.id },
      "AGENT"
    );

    // 3. Execute the agent loop
    const completedRun = await agentRuntime.runLoop(mission.workspaceId, run.id);

    // 4. Handle task result
    if (completedRun.status === "COMPLETED") {
      await db
        .update(tasks)
        .set({ status: "DONE", result: completedRun.result })
        .where(eq(tasks.id, taskId));

      await this.logEvent(
        task.missionId,
        "TASK_DONE",
        { taskId, result: completedRun.result },
        "AGENT"
      );

      // Trigger dependency checks on downstream tasks
      await this.evaluateNextTasks(task.missionId);
    } else if (completedRun.status === "PAUSED") {
      // Task paused on an approval gate
      await db
        .update(tasks)
        .set({ status: "WAITING_APPROVAL", checkpoint: completedRun.result })
        .where(eq(tasks.id, taskId));

      await db
        .update(missions)
        .set({ status: "WAITING_APPROVAL", updatedAt: new Date() })
        .where(eq(missions.id, task.missionId));

      await this.logEvent(
        task.missionId,
        "HANDOFF_TO_HUMAN",
        { taskId, proposedActionId: completedRun.result?.proposedActionId },
        "AGENT"
      );
    } else {
      await db
        .update(tasks)
        .set({ status: "FAILED", result: completedRun.result })
        .where(eq(tasks.id, taskId));

      await db
        .update(missions)
        .set({ status: "FAILED", updatedAt: new Date() })
        .where(eq(missions.id, task.missionId));

      await this.logEvent(
        task.missionId,
        "TASK_FAILED",
        { taskId, error: completedRun.result?.error },
        "AGENT"
      );
    }

    return await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, taskId))
      .limit(1)
      .then((res) => res[0]);
  }

  /**
   * Checks downstream tasks and resumes any that are now unblocked.
   */
  async evaluateNextTasks(missionId: string): Promise<void> {
    const allTasks = await db
      .select()
      .from(tasks)
      .where(eq(tasks.missionId, missionId));

    const pendingOrBlocked = allTasks.filter(
      (t) => t.status === "PENDING" || t.status === "BLOCKED"
    );

    if (pendingOrBlocked.length === 0) {
      // Verify if all tasks are complete
      const allDone = allTasks.every((t) => t.status === "DONE");
      if (allDone) {
        await db
          .update(missions)
          .set({ status: "DONE", updatedAt: new Date() })
          .where(eq(missions.id, missionId));

        await this.logEvent(missionId, "MISSION_COMPLETE", {}, "AGENT");
      }
      return;
    }

    for (const task of pendingOrBlocked) {
      // Try to run blocked/pending task; it internally checks dependencies
      await this.executeTask(task.id);
    }
  }

  /**
   * Resumes a mission and its active waiting task (e.g. after human approval).
   */
  async resumeMission(missionId: string): Promise<any> {
    const [mission] = await db
      .select()
      .from(missions)
      .where(eq(missions.id, missionId))
      .limit(1);

    if (!mission || mission.status !== "WAITING_APPROVAL") {
      throw new Error(`Orchestration Error: Mission ${missionId} is not in WAITING_APPROVAL status.`);
    }

    // Update mission status to RUNNING
    await db
      .update(missions)
      .set({ status: "RUNNING", updatedAt: new Date() })
      .where(eq(missions.id, missionId));

    // Find the task that was waiting for approval
    const [waitingTask] = await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.missionId, missionId),
          eq(tasks.status, "WAITING_APPROVAL")
        )
      )
      .limit(1);

    if (waitingTask) {
      // Set waiting task back to PENDING and re-trigger execution
      await db
        .update(tasks)
        .set({ status: "PENDING" })
        .where(eq(tasks.id, waitingTask.id));

      await this.logEvent(missionId, "MISSION_RESUME", { taskId: waitingTask.id }, "HUMAN");
      await this.executeTask(waitingTask.id);
    }

    return mission;
  }

  /**
   * Logs a mission-specific event timeline.
   */
  private async logEvent(
    missionId: string,
    type: string,
    payload: any,
    actorType: "HUMAN" | "AGENT"
  ): Promise<void> {
    await db.insert(missionEvents).values({
      missionId,
      type,
      payload,
      actorType,
    });
  }
}

export const missionOrchestrator = new MissionOrchestrator();
export default missionOrchestrator;
