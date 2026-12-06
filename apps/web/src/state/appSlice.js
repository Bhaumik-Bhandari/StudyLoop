import { createSlice } from "@reduxjs/toolkit";
import { getAttendanceOverview } from "../lib/attendance.js";

const toDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const plusDays = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toDateKey(date);
};

const demoState = {
  subjects: [
    { id: "dbms", name: "DBMS", examDate: plusDays(12), color: "coral" },
    { id: "maths", name: "Mathematics", examDate: plusDays(25), color: "yellow" },
    { id: "physics", name: "Physics", examDate: plusDays(31), color: "mint" },
  ],
  tasks: [
    { id: "task-1", date: plusDays(0), time: "08:00", subjectId: "dbms", title: "Practice normalization problems", kind: "practice", minutes: 50, done: false, next: true },
    { id: "task-2", date: plusDays(0), time: "10:00", subjectId: "physics", title: "Revise electromagnetic induction", kind: "revise", minutes: 50, done: false, next: false },
    { id: "task-3", date: plusDays(0), time: "14:30", subjectId: "maths", title: "Work through previous questions", kind: "practice", minutes: 50, done: false, next: false },
  ],
  generalTasks: [],
  sessions: [],
  marks: [],
  timetable: [],
  timetablePeriod: { label: "", startDate: "", endDate: "" },
  attendanceSettings: { termStartDate: "", termEndDate: "" },
  attendanceRequirements: [],
  attendanceAnchors: [],
  attendanceRecords: [],
  calendarEvents: [],
  dayCheckIns: [],
  scheduleConstraints: {
    preferredStartTime: "06:00",
    preferredEndTime: "22:00",
    commuteBufferMinutes: 20,
    breakMinutes: 10,
    personalNotes: "",
    fixedCommitments: [],
  },
  coachMessages: [],
  coachInteractionId: null,
  activeSession: null,
  selection: { subjectId: "dbms", mode: "screen", minutes: 50, timerMode: "pomodoro", timerModeDefaultUpdated: true, pomodoroWorkMinutes: 25, pomodoroBreakMinutes: 8, pomodoroBreakCustom: false, pomodoroMaxBreaks: 2 },
  preferences: { bestFocusReminderEnabled: false, reminderSentDate: "", sessionNotificationsEnabled: false, sessionSoundsEnabled: false },
  dailyAvailableHours: 3,
  planGeneratedAt: null,
  planHorizonDays: 7,
  profile: { institutionType: "college", fullName: "", college: "", branch: "", semester: "", school: "", grade: "", board: "" },
  consentAcceptedAt: null,
};

const readSavedState = () => {
  try {
    const owner = window.localStorage.getItem("studyloop.active-owner") || "guest";
    const savedValue = window.localStorage.getItem(`studyloop.data.${owner}`)
      ?? (owner === "guest" ? window.localStorage.getItem("studyloop.demo-state") : null);
    const saved = JSON.parse(savedValue ?? "null");
    if (!saved || typeof saved !== "object") return demoState;
    const state = { ...demoState, ...saved };
    state.subjects = Array.isArray(saved.subjects) ? saved.subjects : demoState.subjects;
    state.tasks = Array.isArray(saved.tasks) ? saved.tasks : demoState.tasks;
    state.generalTasks = Array.isArray(saved.generalTasks) ? saved.generalTasks : [];
    state.sessions = Array.isArray(saved.sessions) ? saved.sessions : [];
    state.marks = Array.isArray(saved.marks) ? saved.marks : [];
    state.timetable = Array.isArray(saved.timetable) ? saved.timetable : [];
    state.timetablePeriod = { ...demoState.timetablePeriod, ...saved.timetablePeriod };
    state.attendanceSettings = { ...demoState.attendanceSettings, ...saved.attendanceSettings };
    state.attendanceRequirements = Array.isArray(saved.attendanceRequirements) ? saved.attendanceRequirements : [];
    state.attendanceAnchors = Array.isArray(saved.attendanceAnchors) ? saved.attendanceAnchors : [];
    state.attendanceRecords = Array.isArray(saved.attendanceRecords) ? saved.attendanceRecords : [];
    state.calendarEvents = Array.isArray(saved.calendarEvents) ? saved.calendarEvents : [];
    state.dayCheckIns = Array.isArray(saved.dayCheckIns) ? saved.dayCheckIns : [];
    state.scheduleConstraints = { ...demoState.scheduleConstraints, ...saved.scheduleConstraints };
    state.scheduleConstraints.fixedCommitments = Array.isArray(saved.scheduleConstraints?.fixedCommitments) ? saved.scheduleConstraints.fixedCommitments : [];
    state.coachMessages = Array.isArray(saved.coachMessages) ? saved.coachMessages.slice(-80) : [];
    state.coachInteractionId = typeof saved.coachInteractionId === "string" && saved.coachInteractionId.length <= 200 ? saved.coachInteractionId : null;
    state.selection = { ...demoState.selection, ...saved.selection };
    state.selection.timerMode = saved.selection?.timerModeDefaultUpdated === true && saved.selection?.timerMode === "standard" ? "standard" : "pomodoro";
    state.selection.timerModeDefaultUpdated = true;
    state.selection.pomodoroWorkMinutes = [25, 50].includes(Number(saved.selection?.pomodoroWorkMinutes)) ? Number(saved.selection.pomodoroWorkMinutes) : 25;
    state.selection.pomodoroBreakCustom = saved.selection?.pomodoroBreakCustom === true;
    state.selection.pomodoroMaxBreaks = [0, 1, 2, 3, 4].includes(Number(saved.selection?.pomodoroMaxBreaks)) ? Number(saved.selection.pomodoroMaxBreaks) : 2;
    state.selection.pomodoroBreakMinutes = state.selection.pomodoroBreakCustom && Number.isInteger(Number(saved.selection?.pomodoroBreakMinutes)) && Number(saved.selection?.pomodoroBreakMinutes) >= 5 && Number(saved.selection?.pomodoroBreakMinutes) <= 15 ? Number(saved.selection.pomodoroBreakMinutes) : Math.max(5, Math.min(15, Math.round(state.selection.minutes / 6)));
    state.preferences = {
      bestFocusReminderEnabled: saved.preferences?.bestFocusReminderEnabled === true,
      reminderSentDate: /^\d{4}-\d{2}-\d{2}$/.test(saved.preferences?.reminderSentDate ?? "") ? saved.preferences.reminderSentDate : "",
      sessionNotificationsEnabled: saved.preferences?.sessionNotificationsEnabled === true,
      sessionSoundsEnabled: saved.preferences?.sessionSoundsEnabled === true,
    };
    state.profile = { ...demoState.profile, ...saved.profile };
    state.dailyAvailableHours = Math.min(12, Math.max(1, Number(saved.dailyAvailableHours) || 3));
    state.planHorizonDays = Number(saved.planHorizonDays) === 14 ? 14 : 7;
    if (!state.subjects.some((subject) => subject.id === state.selection.subjectId)) {
      state.selection.subjectId = state.subjects[0]?.id ?? "";
    }
    return state;
  } catch {
    return demoState;
  }
};

const makeId = (prefix) => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;

const sessionTime = (session) => new Date(session.startedAt ?? session.endedAt ?? 0).getTime();

function createSuggestedPlan(state, today = new Date(), horizonDays = 7) {
  const firstDay = new Date(today);
  firstDay.setHours(0, 0, 0, 0);
  const tasks = [];
  const dailyBlocks = Math.min(4, Math.max(1, Math.floor((Number(state.dailyAvailableHours) * 60 + 10) / 60)));
  const lastStudied = new Map();
  const attendance = new Map(getAttendanceOverview({ ...state, now: today }).map((item) => [item.subjectId, item]));

  for (const session of state.sessions) {
    if (!session.subjectId) continue;
    const key = toDateKey(new Date(sessionTime(session)));
    if (!lastStudied.has(session.subjectId) || key > lastStudied.get(session.subjectId)) lastStudied.set(session.subjectId, key);
  }

  const focusWindows = new Map();
  for (const session of state.sessions) {
    if (!session.focusRating) continue;
    const hour = new Date(sessionTime(session)).getHours();
    const start = Math.floor(hour / 2) * 2;
    const ratings = focusWindows.get(start) ?? [];
    ratings.push(Number(session.focusRating));
    focusWindows.set(start, ratings);
  }
  const bestFocusStart = [...focusWindows.entries()]
    .filter(([, ratings]) => ratings.length >= 2)
    .map(([start, ratings]) => ({ start, average: ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length, count: ratings.length }))
    .sort((a, b) => b.average - a.average || b.count - a.count)[0]?.start;
  for (let offset = 0; offset < horizonDays; offset += 1) {
    const date = new Date(firstDay);
    date.setDate(date.getDate() + offset);
    const dateKey = toDateKey(date);
    const ranked = [...state.subjects].sort((a, b) => {
      const score = (subject) => {
        const examDays = subject.examDate ? Math.round((new Date(`${subject.examDate}T00:00:00`) - new Date(`${dateKey}T00:00:00`)) / 86_400_000) : 90;
        const examUrgency = examDays >= 0 ? 18 / (examDays + 4) : 0;
        const idleDays = lastStudied.has(subject.id) ? Math.max(0, Math.floor((firstDay - new Date(`${lastStudied.get(subject.id)}T00:00:00`)) / 86_400_000)) : 9;
        const neglect = Math.min(idleDays, 21) * 0.22;
        const marks = state.marks.filter((mark) => mark.subjectId === subject.id && Number(mark.total) > 0);
        const average = marks.length ? marks.reduce((total, mark) => total + (Number(mark.score) / Number(mark.total)) * 100, 0) / marks.length : 65;
        const assessmentDays = (state.calendarEvents ?? [])
          .filter((event) => event.subjectId === subject.id && event.date >= dateKey)
          .map((event) => Math.round((new Date(`${event.date}T12:00:00`) - new Date(`${dateKey}T12:00:00`)) / 86_400_000))
          .filter((days) => days <= 14);
        const assessmentUrgency = assessmentDays.length ? 22 / (Math.min(...assessmentDays) + 2) : 0;
        const attendanceRow = attendance.get(subject.id);
        const attendanceRisk = attendanceRow?.lowPercent !== null && attendanceRow?.lowPercent !== undefined
          ? attendanceRow.lowPercent < attendanceRow.requirement * 100
            ? 7 + (attendanceRow.requirement * 100 - attendanceRow.lowPercent) * 0.25
            : attendanceRow.safeBunks !== null && attendanceRow.safeBunks <= 2 ? 3 : 0
          : 0;
        return examUrgency + assessmentUrgency + attendanceRisk + neglect + Math.max(0, 75 - average) * 0.12;
      };
      return score(b) - score(a);
    });

    const constraints = state.scheduleConstraints ?? {};
    const toMinutes = (time, fallback) => {
      if (!/^\d{2}:\d{2}$/.test(time ?? "")) return fallback;
      const [hour, minute] = time.split(":").map(Number);
      return hour * 60 + minute;
    };
    const dayOfWeek = date.getDay();
    const availableStart = toMinutes(constraints.preferredStartTime, 6 * 60);
    const availableEnd = toMinutes(constraints.preferredEndTime, 22 * 60);
    const commuteBuffer = Number(constraints.commuteBufferMinutes ?? 20);
    const occupied = [
      ...(state.timetable ?? []).filter((block) => block.daysOfWeek?.includes(dayOfWeek)),
      ...(constraints.fixedCommitments ?? []).filter((block) => block.daysOfWeek?.includes(dayOfWeek)),
    ].map((block) => ({
      start: Math.max(0, toMinutes(block.startTime, 0) - commuteBuffer),
      end: Math.min(24 * 60, toMinutes(block.endTime, 24 * 60) + commuteBuffer),
    }));
    for (const event of state.calendarEvents ?? []) {
      if (event.date !== dateKey || !event.time) continue;
      const eventStart = toMinutes(event.time, 12 * 60);
      occupied.push({ start: Math.max(0, eventStart - 30), end: Math.min(24 * 60, eventStart + 90) });
    }

    const targetStart = bestFocusStart === undefined ? availableStart + 60 : bestFocusStart * 60;
    const planTimes = [];
    const breakMinutes = Number(constraints.breakMinutes ?? 10);
    const currentMinute = todayKey(date) === toDateKey(new Date()) ? new Date().getHours() * 60 + new Date().getMinutes() : availableStart;
    for (let index = 0; index < Math.min(dailyBlocks, ranked.length); index += 1) {
      const target = targetStart + index * (180 + breakMinutes);
      const candidates = [];
      for (let candidate = Math.max(availableStart, currentMinute); candidate + 50 <= availableEnd; candidate += 30) {
        if (occupied.some((block) => candidate < block.end && candidate + 50 > block.start)) continue;
        candidates.push(candidate);
      }
      candidates.sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b);
      if (!candidates.length) {
        for (let candidate = Math.max(availableStart, currentMinute); candidate + 25 <= availableEnd; candidate += 30) {
          if (occupied.some((block) => candidate < block.end && candidate + 25 > block.start)) continue;
          candidates.push(candidate);
        }
        candidates.sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b);
      }
      if (!candidates.length) break;
      const start = candidates[0];
      planTimes.push({
        time: `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`,
        minutes: start + 50 <= availableEnd && !occupied.some((block) => start < block.end && start + 50 > block.start) ? 50 : 25,
        start,
      });
      occupied.push({ start, end: start + planTimes.at(-1).minutes + breakMinutes });
    }
    for (let slot = 0; slot < planTimes.length; slot += 1) {
      const subject = ranked[(slot + offset) % ranked.length];
      const { time, minutes } = planTimes[slot];
      const titles = slot % 2 === 0
        ? ["Review one topic", "Practice key questions", "Recall without notes", "Check mistakes and retry"]
        : ["Solve a focused problem set", "Revise your weakest topic", "Work through past questions", "Make a short summary"];
      tasks.push({
        id: makeId("plan"),
        date: dateKey,
        time,
        subjectId: subject.id,
        title: titles[(offset + slot) % titles.length],
        kind: slot % 2 === 0 ? "revise" : "practice",
        minutes,
        done: false,
        next: false,
      });
    }
  }

  if (tasks.length) tasks[0].next = true;
  return tasks;
}

const appSlice = createSlice({
  name: "app",
  initialState: readSavedState(),
  reducers: {
    loadSavedStudyData() {
      return readSavedState();
    },
    updateSelection(state, action) {
      const previousMinutes = state.selection.minutes;
      state.selection = { ...state.selection, ...action.payload };
      if (Object.hasOwn(action.payload, "timerMode")) state.selection.timerModeDefaultUpdated = true;
      if (Object.hasOwn(action.payload, "pomodoroBreakMinutes")) state.selection.pomodoroBreakCustom = true;
      if (action.payload.minutes && action.payload.minutes !== previousMinutes && !state.selection.pomodoroBreakCustom) state.selection.pomodoroBreakMinutes = Math.max(5, Math.min(15, Math.round(action.payload.minutes / 6)));
    },
    setBestFocusReminderEnabled(state, action) {
      state.preferences.bestFocusReminderEnabled = Boolean(action.payload);
      if (!action.payload) state.preferences.reminderSentDate = "";
    },
    setSessionNotificationsEnabled(state, action) {
      state.preferences.sessionNotificationsEnabled = Boolean(action.payload);
    },
    setSessionSoundsEnabled(state, action) {
      state.preferences.sessionSoundsEnabled = Boolean(action.payload);
    },
    markBestFocusReminderSent(state, action) {
      state.preferences.reminderSentDate = action.payload;
    },
    saveLocalProfile: {
      reducer(state, action) {
        state.profile = action.payload.profile;
        state.consentAcceptedAt = action.payload.acceptedAt;
      },
      prepare(profile) {
        return { payload: { profile, acceptedAt: Date.now() } };
      },
    },
    setProfileFullName(state, action) {
      state.profile.fullName = typeof action.payload === "string" ? action.payload.trim().slice(0, 80) : "";
    },
    replaceStudyData: {
      reducer(state, action) {
        const data = action.payload.data;
        state.profile = data.profile;
        state.subjects = data.subjects;
        state.tasks = data.tasks;
        state.generalTasks = Array.isArray(data.generalTasks) ? data.generalTasks : [];
        state.sessions = data.sessions;
        state.marks = data.marks;
        state.timetable = Array.isArray(data.timetable) ? data.timetable : [];
        state.timetablePeriod = { ...demoState.timetablePeriod, ...data.timetablePeriod };
        state.attendanceSettings = { ...demoState.attendanceSettings, ...data.attendanceSettings };
        state.attendanceRequirements = Array.isArray(data.attendanceRequirements) ? data.attendanceRequirements : [];
        state.attendanceAnchors = Array.isArray(data.attendanceAnchors) ? data.attendanceAnchors : [];
        state.attendanceRecords = Array.isArray(data.attendanceRecords) ? data.attendanceRecords : [];
        state.calendarEvents = Array.isArray(data.calendarEvents) ? data.calendarEvents : [];
        state.dayCheckIns = Array.isArray(data.dayCheckIns) ? data.dayCheckIns : [];
        state.scheduleConstraints = {
          ...demoState.scheduleConstraints,
          ...data.scheduleConstraints,
          fixedCommitments: Array.isArray(data.scheduleConstraints?.fixedCommitments) ? data.scheduleConstraints.fixedCommitments : [],
        };
        state.activeSession = data.activeSession;
        state.selection = { ...demoState.selection, ...data.selection };
        state.preferences = { ...demoState.preferences, ...data.preferences };
        state.dailyAvailableHours = data.dailyAvailableHours;
        state.planGeneratedAt = data.planGeneratedAt;
        state.planHorizonDays = data.planHorizonDays;
      },
      prepare(data) {
        return { payload: { data } };
      },
    },
    toggleTask(state, action) {
      const task = state.tasks.find((item) => item.id === action.payload);
      if (task) {
        task.done = !task.done;
        state.tasks.forEach((item) => { item.next = false; });
        const nextTask = state.tasks.find((item) => !item.done);
        if (nextTask) nextTask.next = true;
      }
    },
    addGeneralTask: {
      reducer(state, action) { state.generalTasks.unshift(action.payload); },
      prepare(payload) { return { payload: { ...payload, id: makeId("todo"), done: false, createdAt: Date.now() } }; },
    },
    toggleGeneralTask(state, action) {
      const task = state.generalTasks.find((item) => item.id === action.payload);
      if (task) task.done = !task.done;
    },
    deleteGeneralTask(state, action) {
      state.generalTasks = state.generalTasks.filter((item) => item.id !== action.payload);
    },
    addSessionTask: {
      reducer(state, action) { state.activeSession?.sessionTasks?.push(action.payload); },
      prepare(payload) { return { payload: { ...payload, id: makeId("session-task"), done: false } }; },
    },
    toggleSessionTask(state, action) {
      const task = state.activeSession?.sessionTasks?.find((item) => item.id === action.payload);
      if (task) task.done = !task.done;
    },
    moveIncompleteSessionTasksToGeneral(state) {
      for (const task of state.activeSession?.sessionTasks ?? []) {
        if (!task.done) state.generalTasks.unshift({ id: makeId("todo"), title: task.title, done: false, createdAt: Date.now(), fromSession: true });
      }
      if (state.activeSession) state.activeSession.sessionTasks = (state.activeSession.sessionTasks ?? []).map((task) => ({ ...task, done: true }));
    },
    extendSession(state, action) {
      if (state.activeSession && Number.isInteger(action.payload) && action.payload >= 5 && action.payload <= 60) {
        state.activeSession.plannedMinutes += action.payload;
        if (state.activeSession.timerMode === "pomodoro" && state.activeSession.pomodoroPhase === "complete") {
          state.activeSession.pomodoroPhase = "focus";
          state.activeSession.pomodoroPhaseStartedAt = Date.now();
          state.activeSession.pomodoroPhaseElapsedMs = 0;
        }
      }
    },
    setPlan(state, action) {
      state.tasks = action.payload.tasks;
      state.planGeneratedAt = action.payload.generatedAt;
      state.planHorizonDays = action.payload.horizonDays;
    },
    startSession: {
      reducer(state, action) {
      if (state.activeSession) return;
      const subject = state.subjects.find((item) => item.id === state.selection.subjectId);
      if (!subject) return;
      state.activeSession = {
        id: action.payload.id,
        serverSessionId: null,
        subjectId: subject.id,
        subjectName: subject.name,
        mode: state.selection.mode,
        plannedMinutes: state.selection.minutes,
        timerMode: state.selection.timerMode,
        pomodoroWorkMinutes: state.selection.pomodoroWorkMinutes,
        pomodoroBreakMinutes: state.selection.pomodoroBreakMinutes,
        pomodoroMaxBreaks: state.selection.pomodoroMaxBreaks,
        pomodoroBreaksTaken: 0,
        sessionTasks: [],
        pomodoroPhase: "focus",
        pomodoroPhaseStartedAt: action.payload.startedAt,
        pomodoroPhaseElapsedMs: 0,
        pomodoroFocusElapsedMs: 0,
        startedAt: action.payload.startedAt,
        pausedAt: null,
        pausedTotalMs: 0,
      };
      },
      prepare() {
        return { payload: { id: makeId("session"), startedAt: Date.now() } };
      },
    },
    attachServerSession(state, action) {
      if (state.activeSession?.id === action.payload.clientSessionId) state.activeSession.serverSessionId = action.payload.serverSessionId;
    },
    pauseSession: {
      reducer(state, action) {
        if (state.activeSession && !state.activeSession.pausedAt) {
          state.activeSession.pausedAt = action.payload.pausedAt;
          if (state.activeSession.timerMode === "pomodoro") {
            const elapsed = Math.max(0, action.payload.pausedAt - Number(state.activeSession.pomodoroPhaseStartedAt ?? action.payload.pausedAt));
            state.activeSession.pomodoroPhaseElapsedMs = Number(state.activeSession.pomodoroPhaseElapsedMs ?? 0) + elapsed;
          }
        }
      },
      prepare() {
        return { payload: { pausedAt: Date.now() } };
      },
    },
    resumeSession: {
      reducer(state, action) {
        if (!state.activeSession?.pausedAt) return;
        state.activeSession.pausedTotalMs = Number(state.activeSession.pausedTotalMs ?? 0) + action.payload.resumedAt - state.activeSession.pausedAt;
        state.activeSession.pausedAt = null;
        if (state.activeSession.timerMode === "pomodoro") state.activeSession.pomodoroPhaseStartedAt = action.payload.resumedAt;
      },
      prepare() {
        return { payload: { resumedAt: Date.now() } };
      },
    },
    completePomodoroPhase(state, action) {
      if (!state.activeSession || state.activeSession.timerMode !== "pomodoro") return;
      if (state.activeSession.pomodoroPhase === "focus" && action.payload.focusElapsedMs) {
        state.activeSession.pomodoroFocusElapsedMs = Number(state.activeSession.pomodoroFocusElapsedMs ?? 0) + action.payload.focusElapsedMs;
      }
      if (state.activeSession.pomodoroPhase === "focus" && action.payload.phase === "break") {
        state.activeSession.pomodoroBreaksTaken = Number(state.activeSession.pomodoroBreaksTaken ?? 0) + 1;
      }
      state.activeSession.pomodoroPhase = action.payload.phase;
      state.activeSession.pomodoroPhaseStartedAt = action.payload.startedAt;
      state.activeSession.pomodoroPhaseElapsedMs = 0;
    },
    finishSession: {
      reducer(state, action) {
      if (!state.activeSession) return;
      state.sessions.unshift({
        ...state.activeSession,
        endedAt: action.payload.endedAt,
        actualMinutes: action.payload.actualMinutes,
        focusRating: action.payload.focusRating,
      });
      state.activeSession = null;
      },
      prepare(payload) {
        return { payload: { ...payload, endedAt: Date.now() } };
      },
    },
    addManualSession: {
      reducer(state, action) {
      const subject = state.subjects.find((item) => item.id === action.payload.subjectId);
      if (!subject) return;
      const startedAt = new Date(`${action.payload.date}T${action.payload.time || "12:00"}:00`).getTime();
      state.sessions.unshift({
        id: action.payload.id,
        subjectId: subject.id,
        subjectName: subject.name,
        mode: "paper",
        plannedMinutes: Number(action.payload.actualMinutes),
        actualMinutes: Number(action.payload.actualMinutes),
        focusRating: Number(action.payload.focusRating),
        startedAt,
        endedAt: startedAt + Number(action.payload.actualMinutes) * 60_000,
        manual: true,
      });
      },
      prepare(payload) {
        return { payload: { ...payload, id: makeId("session") } };
      },
    },
    updateSession(state, action) {
      const session = state.sessions.find((item) => item.id === action.payload.id);
      if (!session) return;
      session.actualMinutes = Number(action.payload.actualMinutes);
      session.focusRating = Number(action.payload.focusRating);
      if (action.payload.date) {
        const previous = new Date(sessionTime(session));
        const time = action.payload.time ?? `${String(previous.getHours()).padStart(2, "0")}:${String(previous.getMinutes()).padStart(2, "0")}`;
        const nextStartedAt = new Date(`${action.payload.date}T${time}:00`).getTime();
        session.startedAt = nextStartedAt;
        if (session.endedAt) session.endedAt = nextStartedAt + session.actualMinutes * 60_000;
      }
    },
    deleteSession(state, action) {
      state.sessions = state.sessions.filter((item) => item.id !== action.payload);
    },
    addSubject: {
      reducer(state, action) {
      const subject = { ...action.payload, color: action.payload.color ?? "mint" };
      state.subjects.push(subject);
      if (!state.selection.subjectId) state.selection.subjectId = subject.id;
      },
      prepare(payload) {
        return { payload: { ...payload, id: makeId("subject") } };
      },
    },
    updateSubject(state, action) {
      const subject = state.subjects.find((item) => item.id === action.payload.id);
      if (subject) Object.assign(subject, action.payload);
      if (state.activeSession?.subjectId === action.payload.id) state.activeSession.subjectName = action.payload.name;
      state.sessions.forEach((session) => {
        if (session.subjectId === action.payload.id) session.subjectName = action.payload.name;
      });
    },
    deleteSubject(state, action) {
      if (state.activeSession?.subjectId === action.payload) return;
      const subject = state.subjects.find((item) => item.id === action.payload);
      if (!subject) return;
      state.subjects = state.subjects.filter((item) => item.id !== action.payload);
      state.tasks = state.tasks.filter((item) => item.subjectId !== action.payload);
      state.marks = state.marks.filter((item) => item.subjectId !== action.payload);
      state.attendanceRequirements = state.attendanceRequirements.filter((item) => item.subjectId !== action.payload);
      state.attendanceAnchors = state.attendanceAnchors.filter((item) => item.subjectId !== action.payload);
      state.attendanceRecords = state.attendanceRecords.filter((item) => item.subjectId !== action.payload);
      state.calendarEvents = state.calendarEvents.filter((item) => item.subjectId !== action.payload);
      state.timetable.forEach((entry) => { if (entry.subjectId === action.payload) delete entry.subjectId; });
      if (state.selection.subjectId === action.payload) state.selection.subjectId = state.subjects[0]?.id ?? "";
      if (state.activeSession?.subjectId === action.payload) state.activeSession = null;
    },
    addMark: {
      reducer(state, action) {
      const subject = state.subjects.find((item) => item.id === action.payload.subjectId);
      if (!subject) return;
      state.marks.unshift({ ...action.payload, subjectName: subject.name, score: Number(action.payload.score), total: Number(action.payload.total) });
      },
      prepare(payload) {
        return { payload: { ...payload, id: makeId("mark") } };
      },
    },
    updateMark(state, action) {
      const mark = state.marks.find((item) => item.id === action.payload.id);
      if (!mark) return;
      const subject = state.subjects.find((item) => item.id === action.payload.subjectId);
      Object.assign(mark, action.payload, { score: Number(action.payload.score), total: Number(action.payload.total), subjectName: subject?.name ?? mark.subjectName });
    },
    deleteMark(state, action) {
      state.marks = state.marks.filter((item) => item.id !== action.payload);
    },
    setDailyAvailableHours(state, action) {
      state.dailyAvailableHours = Math.min(12, Math.max(1, Number(action.payload) || 1));
    },
    setTimetable(state, action) {
      state.timetable = action.payload;
    },
    setTimetablePeriod(state, action) {
      state.timetablePeriod = {
        label: String(action.payload.label ?? "").trim().slice(0, 80),
        startDate: action.payload.startDate ?? "",
        endDate: action.payload.endDate ?? "",
      };
    },
    addTimetableEntry: {
      reducer(state, action) {
        state.timetable.push(action.payload);
      },
      prepare(payload) {
        return { payload: { ...payload, id: makeId("class") } };
      },
    },
    deleteTimetableEntry(state, action) {
      state.timetable = state.timetable.filter((entry) => entry.id !== action.payload);
      state.attendanceRecords = state.attendanceRecords.filter((record) => record.slotId !== action.payload);
    },
    updateTimetableEntry(state, action) {
      const entry = state.timetable.find((item) => item.id === action.payload.id);
      if (entry) Object.assign(entry, action.payload);
    },
    setScheduleConstraints(state, action) {
      state.scheduleConstraints = { ...state.scheduleConstraints, ...action.payload };
    },
    addCoachMessage(state, action) {
      state.coachMessages = [...state.coachMessages.slice(-79), action.payload];
    },
    clearCoachChat(state) {
      state.coachMessages = [];
      state.coachInteractionId = null;
    },
    setCoachInteractionId(state, action) {
      state.coachInteractionId = typeof action.payload === "string" && action.payload.length <= 200 ? action.payload : null;
    },
    setAttendanceSettings(state, action) {
      state.attendanceSettings = { ...state.attendanceSettings, ...action.payload };
    },
    setAttendanceRequirement(state, action) {
      const existing = state.attendanceRequirements.find((item) => item.subjectId === action.payload.subjectId);
      if (existing) existing.requirement = Number(action.payload.requirement);
      else state.attendanceRequirements.push({ subjectId: action.payload.subjectId, requirement: Number(action.payload.requirement) });
    },
    setAttendanceAnchor(state, action) {
      state.attendanceAnchors = state.attendanceAnchors.filter((item) => item.subjectId !== action.payload.subjectId);
      if (action.payload.anchor) state.attendanceAnchors.push(action.payload.anchor);
    },
    setAttendanceRecord(state, action) {
      state.attendanceRecords = state.attendanceRecords.filter((record) => !(record.slotId === action.payload.slotId && record.date === action.payload.date));
      if (action.payload.state !== "unconfirmed") state.attendanceRecords.push(action.payload);
    },
    addCalendarEvent: {
      reducer(state, action) {
        state.calendarEvents.push(action.payload);
      },
      prepare(payload) {
        return { payload: { ...payload, id: makeId("event") } };
      },
    },
    updateCalendarEvent(state, action) {
      const event = state.calendarEvents.find((item) => item.id === action.payload.id);
      if (event) Object.assign(event, action.payload);
    },
    deleteCalendarEvent(state, action) {
      state.calendarEvents = state.calendarEvents.filter((event) => event.id !== action.payload);
    },
    setDayCheckIn(state, action) {
      state.dayCheckIns = state.dayCheckIns.filter((entry) => entry.date !== action.payload.date);
      state.dayCheckIns.push({ ...action.payload, updatedAt: Date.now() });
    },
    clearAllData() {
      return {
        ...demoState,
        subjects: [],
        tasks: [],
        generalTasks: [],
        sessions: [],
        marks: [],
        timetable: [],
        timetablePeriod: { ...demoState.timetablePeriod },
        attendanceSettings: { ...demoState.attendanceSettings },
        attendanceRequirements: [],
        attendanceAnchors: [],
        attendanceRecords: [],
        calendarEvents: [],
        dayCheckIns: [],
        scheduleConstraints: { ...demoState.scheduleConstraints, fixedCommitments: [] },
        coachMessages: [],
        coachInteractionId: null,
        activeSession: null,
        selection: { ...demoState.selection, subjectId: "" },
        preferences: { ...demoState.preferences },
        profile: { ...demoState.profile },
        consentAcceptedAt: null,
      };
    },
  },
});

export const {
  loadSavedStudyData,
  updateSelection,
  setBestFocusReminderEnabled,
  setSessionNotificationsEnabled,
  setSessionSoundsEnabled,
  markBestFocusReminderSent,
  saveLocalProfile,
  setProfileFullName,
  replaceStudyData,
  toggleTask,
  addGeneralTask,
  toggleGeneralTask,
  deleteGeneralTask,
  addSessionTask,
  toggleSessionTask,
  moveIncompleteSessionTasksToGeneral,
  extendSession,
  setPlan,
  startSession,
  attachServerSession,
  pauseSession,
  resumeSession,
  completePomodoroPhase,
  finishSession,
  addManualSession,
  updateSession,
  deleteSession,
  addSubject,
  updateSubject,
  deleteSubject,
  addMark,
  updateMark,
  deleteMark,
  setDailyAvailableHours,
  setTimetable,
  setTimetablePeriod,
  addTimetableEntry,
  deleteTimetableEntry,
  updateTimetableEntry,
  setScheduleConstraints,
  addCoachMessage,
  clearCoachChat,
  setCoachInteractionId,
  setAttendanceSettings,
  setAttendanceRequirement,
  setAttendanceAnchor,
  setAttendanceRecord,
  addCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  setDayCheckIn,
  clearAllData,
} = appSlice.actions;
export const generatePlan = (days = 7) => (dispatch, getState) => {
  const state = getState().app;
  const horizonDays = Number(days) === 14 ? 14 : 7;
  const doneTaskKeys = new Set(state.tasks.filter((task) => task.done).map((task) => `${task.date}:${task.subjectId}:${task.title}`));
  const tasks = createSuggestedPlan(state, new Date(), horizonDays).map((task) => ({
    ...task,
    done: doneTaskKeys.has(`${task.date}:${task.subjectId}:${task.title}`),
  }));
  tasks.forEach((task) => { task.next = false; });
  const nextTask = tasks.find((task) => !task.done);
  if (nextTask) nextTask.next = true;
  dispatch(appSlice.actions.setPlan({ tasks, generatedAt: Date.now(), horizonDays }));
};
export { toDateKey };
export default appSlice.reducer;
