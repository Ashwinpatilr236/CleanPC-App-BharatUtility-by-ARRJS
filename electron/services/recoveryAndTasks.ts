import { shell } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CustomStartupTask,
  ScheduledScanConfig,
  WindowsChangeEvent,
} from '../../src/types/cleanpc';

const BLOCKED_CMD_PATTERNS = [/format\s+/i, /del\s+\/f/i, /rm\s+-rf/i, /reg\s+delete/i, /bcdedit/i];

export class CustomTasksAndSchedulesStore {
  private tasksPath: string;
  private schedulesPath: string;
  private changesPath: string;

  constructor(userDataDir: string) {
    fs.mkdirSync(userDataDir, { recursive: true });
    this.tasksPath = path.join(userDataDir, 'cleanpc-custom-tasks.json');
    this.schedulesPath = path.join(userDataDir, 'cleanpc-schedules.json');
    this.changesPath = path.join(userDataDir, 'cleanpc-changes.json');
  }

  getTasks(): CustomStartupTask[] {
    try {
      if (fs.existsSync(this.tasksPath)) {
        return JSON.parse(fs.readFileSync(this.tasksPath, 'utf-8'));
      }
    } catch {}
    return [];
  }

  saveTask(task: CustomStartupTask): { ok: boolean; tasks: CustomStartupTask[]; error?: string } {
    for (const pat of BLOCKED_CMD_PATTERNS) {
      if (pat.test(task.targetPath) || pat.test(task.arguments)) {
        return {
          ok: false,
          tasks: this.getTasks(),
          error: 'Blocked potentially destructive command pattern.',
        };
      }
    }
    const list = this.getTasks();
    const idx = list.findIndex((t) => t.id === task.id);
    if (idx >= 0) list[idx] = task;
    else list.unshift(task);
    fs.writeFileSync(this.tasksPath, JSON.stringify(list, null, 2), 'utf-8');
    return { ok: true, tasks: list };
  }

  deleteTask(id: string): CustomStartupTask[] {
    const list = this.getTasks().filter((t) => t.id !== id);
    fs.writeFileSync(this.tasksPath, JSON.stringify(list, null, 2), 'utf-8');
    return list;
  }

  runTaskNow(task: CustomStartupTask): { ok: boolean; error?: string } {
    try {
      const cleanTarget = task.targetPath.trim().replace(/^"+|"+$/g, '');
      const cwd =
        task.workingDirectory && fs.existsSync(task.workingDirectory)
          ? task.workingDirectory
          : undefined;

      if (!task.arguments && fs.existsSync(cleanTarget)) {
        shell.openPath(cleanTarget);
        return { ok: true };
      }

      const args = task.arguments ? task.arguments.match(/(?:[^\s"]+|"[^"]*")+/g) || [] : [];
      spawn(cleanTarget, args, {
        cwd,
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      }).unref();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  getSchedules(): ScheduledScanConfig[] {
    try {
      if (fs.existsSync(this.schedulesPath)) {
        return JSON.parse(fs.readFileSync(this.schedulesPath, 'utf-8'));
      }
    } catch {}
    return [
      {
        id: 'sched-weekly-smart',
        name: 'Weekly Smart Scan (Scan Only)',
        frequency: 'weekly',
        time: '10:00',
        enabled: false,
        lastRunAt: null,
      },
    ];
  }

  saveSchedule(sched: ScheduledScanConfig): ScheduledScanConfig[] {
    const list = this.getSchedules();
    const idx = list.findIndex((s) => s.id === sched.id);
    if (idx >= 0) list[idx] = sched;
    else list.push(sched);
    fs.writeFileSync(this.schedulesPath, JSON.stringify(list, null, 2), 'utf-8');
    return list;
  }

  deleteSchedule(id: string): ScheduledScanConfig[] {
    const list = this.getSchedules().filter((s) => s.id !== id);
    fs.writeFileSync(this.schedulesPath, JSON.stringify(list, null, 2), 'utf-8');
    return list;
  }

  getChanges(): WindowsChangeEvent[] {
    try {
      if (fs.existsSync(this.changesPath)) {
        return JSON.parse(fs.readFileSync(this.changesPath, 'utf-8'));
      }
    } catch {}
    return [];
  }

  recordChange(ev: WindowsChangeEvent): WindowsChangeEvent[] {
    const list = [ev, ...this.getChanges()].slice(0, 100);
    fs.writeFileSync(this.changesPath, JSON.stringify(list, null, 2), 'utf-8');
    return list;
  }
}
