import React, { useEffect, useState } from 'react';
import { Play, Plus, Power, ShieldCheck, Trash2 } from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { CustomStartupTask } from '../types/cleanpc';

export const CustomTasksView: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const [tasks, setTasks] = useState<CustomStartupTask[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [taskType, setTaskType] = useState<CustomStartupTask['taskType']>('exe');
  const [targetPath, setTargetPath] = useState('');
  const [args, setArgs] = useState('');
  const [workingDir, setWorkingDir] = useState('');
  const [delaySeconds, setDelaySeconds] = useState(0);

  useEffect(() => {
    window.cleanpc.getCustomTasks().then(setTasks);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !targetPath.trim()) {
      onNotify('Please provide both a task name and a valid target path.');
      return;
    }
    const task: CustomStartupTask = {
      id: `task_${Date.now()}`,
      name: name.trim(),
      taskType,
      targetPath: targetPath.trim(),
      arguments: args.trim(),
      workingDirectory: workingDir.trim(),
      delaySeconds,
      enabled: true,
      createdAt: new Date().toISOString(),
      lastRunAt: null,
    };
    const res = await window.cleanpc.saveCustomTask(task);
    if (res.ok) {
      setTasks(res.tasks);
      setFormOpen(false);
      setName('');
      setTargetPath('');
      setArgs('');
      setWorkingDir('');
      onNotify('Custom startup task saved.');
    } else {
      onNotify(res.error || 'Task blocked by security validation.');
    }
  };

  const handleToggle = async (t: CustomStartupTask) => {
    const res = await window.cleanpc.saveCustomTask({ ...t, enabled: !t.enabled });
    if (res.ok) setTasks(res.tasks);
  };

  const handleDelete = async (id: string) => {
    setTasks(await window.cleanpc.deleteCustomTask(id));
    onNotify('Custom task deleted.');
  };

  const handleRunNow = async (t: CustomStartupTask) => {
    const res = await window.cleanpc.runCustomTaskNow(t);
    onNotify(res.ok ? `Launched: ${t.name}` : res.error || 'Launch failed');
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Custom Startup Task Manager"
        subtitle="Create and test user-defined CleanPC startup tasks safely without altering Windows core entries"
        actions={
          <button
            onClick={() => setFormOpen((o) => !o)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Custom Task
          </button>
        }
      />

      {formOpen && (
        <GlassCard className="p-5">
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Task Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Work Workspace Launcher"
                className="w-full px-3 py-2 rounded-xl bg-slate-500/10 border border-[var(--border-glass)]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Task Type</label>
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as CustomStartupTask['taskType'])}
                className="w-full px-3 py-2 rounded-xl bg-slate-500/10 border border-[var(--border-glass)]"
              >
                <option value="exe">Executable (.exe)</option>
                <option value="app">Installed Application</option>
                <option value="shortcut">Shortcut (.lnk)</option>
                <option value="folder">Folder</option>
                <option value="document">Document</option>
                <option value="script">Approved Script</option>
                <option value="command">Validated Command</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[var(--text-muted)] mb-1">Target Path / Command</label>
              <input
                value={targetPath}
                onChange={(e) => setTargetPath(e.target.value)}
                placeholder="C:\Program Files\..."
                className="w-full px-3 py-2 rounded-xl bg-slate-500/10 border border-[var(--border-glass)]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Arguments (Optional)</label>
              <input
                value={args}
                onChange={(e) => setArgs(e.target.value)}
                placeholder="--minimized"
                className="w-full px-3 py-2 rounded-xl bg-slate-500/10 border border-[var(--border-glass)]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Startup Delay (seconds)</label>
              <input
                type="number"
                min={0}
                max={300}
                value={delaySeconds}
                onChange={(e) => setDelaySeconds(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-500/10 border border-[var(--border-glass)]"
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-xl glass-panel cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl font-semibold text-white bg-sky-500 cursor-pointer"
              >
                Save Task
              </button>
            </div>
          </form>
        </GlassCard>
      )}

      <GlassCard className="divide-y divide-[var(--border-glass)]">
        {tasks.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No CleanPC custom startup tasks yet. Click <strong>Add Custom Task</strong> to create one.
          </div>
        ) : (
          tasks.map((t) => (
            <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Power className={`w-4 h-4 ${t.enabled ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`} />
                  <span className="font-semibold text-sm">{t.name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30">
                    CleanPC Task • {t.taskType}
                  </span>
                  {t.delaySeconds > 0 && (
                    <span className="text-[var(--text-muted)]">Delay: {t.delaySeconds}s</span>
                  )}
                </div>
                <div className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                  {t.targetPath} {t.arguments}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleRunNow(t)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg glass-panel glass-panel-hover cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-400" /> Test
                </button>
                <button
                  onClick={() => handleToggle(t)}
                  className="px-3 py-1.5 rounded-lg glass-panel glass-panel-hover cursor-pointer"
                >
                  {t.enabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  onClick={() => handleDelete(t.id)}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  title="Delete task"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </GlassCard>

      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <ShieldCheck className="w-4 h-4 text-sky-400" />
        <span>CleanPC custom tasks are stored separately from Windows Registry Run keys and validated before saving.</span>
      </div>
    </div>
  );
};
