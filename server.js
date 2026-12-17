const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Helper to compute metrics
function computeMetrics(processes) {
    let totalWT = 0;
    let totalTAT = 0;
    processes.forEach(p => {
        p.tat = p.ct - p.at;
        p.wt = p.tat - p.bt;
        totalWT += p.wt;
        totalTAT += p.tat;
    });
    const n = processes.length;
    return {
        results: processes,
        avgWT: n ? +(totalWT / n).toFixed(2) : 0,
        avgTAT: n ? +(totalTAT / n).toFixed(2) : 0
    };
}

// 1. FCFS (First-Come, First-Served)
function fcfs(input) {
    const procs = input.map(p => ({ ...p })).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
    const gantt = [];
    let time = 0;

    for (const p of procs) {
        if (time < p.at) {
            gantt.push({ id: 'IDLE', start: time, end: p.at });
            time = p.at;
        }
        gantt.push({ id: p.id, start: time, end: time + p.bt });
        time += p.bt;
        p.ct = time;
    }

    return { algorithm: 'FCFS', gantt, ...computeMetrics(procs) };
}

// 2. SJF (Non-Preemptive Shortest Job First)
function sjf(input) {
    const procs = input.map(p => ({ ...p, done: false }));
    const gantt = [];
    let time = 0;
    let completed = 0;
    const n = procs.length;

    while (completed < n) {
        const available = procs.filter(p => !p.done && p.at <= time);
        if (available.length === 0) {
            const nextAt = Math.min(...procs.filter(p => !p.done).map(p => p.at));
            gantt.push({ id: 'IDLE', start: time, end: nextAt });
            time = nextAt;
            continue;
        }
        available.sort((a, b) => a.bt - b.bt || a.at - b.at);
        const p = available[0];
        gantt.push({ id: p.id, start: time, end: time + p.bt });
        time += p.bt;
        p.ct = time;
        p.done = true;
        completed++;
    }

    return { algorithm: 'SJF', gantt, ...computeMetrics(procs) };
}

// 3. Priority Scheduling (Non-Preemptive, lower number = higher priority)
function priorityScheduling(input) {
    const procs = input.map(p => ({ ...p, done: false }));
    const gantt = [];
    let time = 0;
    let completed = 0;
    const n = procs.length;

    while (completed < n) {
        const available = procs.filter(p => !p.done && p.at <= time);
        if (available.length === 0) {
            const nextAt = Math.min(...procs.filter(p => !p.done).map(p => p.at));
            gantt.push({ id: 'IDLE', start: time, end: nextAt });
            time = nextAt;
            continue;
        }
        available.sort((a, b) => a.priority - b.priority || a.at - b.at);
        const p = available[0];
        gantt.push({ id: p.id, start: time, end: time + p.bt });
        time += p.bt;
        p.ct = time;
        p.done = true;
        completed++;
    }

    return { algorithm: 'Priority', gantt, ...computeMetrics(procs) };
}

// 4. Round Robin
function roundRobin(input, quantum) {
    const q = Math.max(1, parseInt(quantum, 10) || 2);
    const procs = input.map(p => ({ ...p, rem: p.bt, ct: 0 }));
    procs.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

    const gantt = [];
    const queue = [];
    let time = 0;
    let idx = 0;
    let completed = 0;
    const n = procs.length;

    while (completed < n) {
        while (idx < n && procs[idx].at <= time) {
            queue.push(procs[idx]);
            idx++;
        }

        if (queue.length === 0) {
            const nextAt = procs[idx].at;
            gantt.push({ id: 'IDLE', start: time, end: nextAt });
            time = nextAt;
            while (idx < n && procs[idx].at <= time) {
                queue.push(procs[idx]);
                idx++;
            }
        }

        const p = queue.shift();
        const runTime = Math.min(q, p.rem);
        gantt.push({ id: p.id, start: time, end: time + runTime });
        time += runTime;
        p.rem -= runTime;

        while (idx < n && procs[idx].at <= time) {
            queue.push(procs[idx]);
            idx++;
        }

        if (p.rem > 0) {
            queue.push(p);
        } else {
            p.ct = time;
            completed++;
        }
    }

    return { algorithm: `Round Robin (Q=${q})`, gantt, ...computeMetrics(procs) };
}

// API Endpoint
app.post('/api/simulate', (req, res) => {
    const { algorithm, quantum, processes } = req.body;
    if (!Array.isArray(processes) || processes.length === 0) {
        return res.status(400).json({ error: 'Please provide at least one process.' });
    }

    const cleanProcs = processes.map((p, i) => ({
        id: String(p.id || `P${i + 1}`),
        at: Math.max(0, Number(p.at) || 0),
        bt: Math.max(1, Number(p.bt) || 1),
        priority: Number(p.priority) || 1
    }));

    if (algorithm === 'ALL') {
        return res.json({
            comparison: [
                fcfs(cleanProcs),
                sjf(cleanProcs),
                priorityScheduling(cleanProcs),
                roundRobin(cleanProcs, quantum)
            ]
        });
    }

    let result;
    switch (algorithm) {
        case 'FCFS': result = fcfs(cleanProcs); break;
        case 'SJF': result = sjf(cleanProcs); break;
        case 'PRIORITY': result = priorityScheduling(cleanProcs); break;
        case 'RR': result = roundRobin(cleanProcs, quantum); break;
        default: result = fcfs(cleanProcs);
    }

    res.json(result);
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});