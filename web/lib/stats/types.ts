export type ISODate = string; // YYYY-MM-DD in the user's timezone
export type ActivityType = 'binary' | 'measurable' | 'observation';
export type DayStatus = 'done' | 'partial' | 'missed' | 'rest' | 'open' | 'future';

export interface Activity {
  id: string;
  name: string;
  category: string;
  type: ActivityType;
  schedule: number[]; // 0-6, Monday = 0
  goalId: string | null;
  start: ISODate;
  status: 'active' | 'paused' | 'archived';
  gaps?: [ISODate, ISODate | null][];
  once?: ISODate;
  target?: number;
  unit?: string;
  step?: number;
}
export interface Checkin { done?: boolean; value?: number | null; note?: string; detail?: unknown }
export interface Goal {
  id: string; title: string; category: string; target: number; unit: string;
  driver: string; start: ISODate; deadline: ISODate;
}
export interface State {
  today: ISODate;
  habits: Activity[];
  goals: Goal[];
  checkins: Record<ISODate, Record<string, Checkin>>;
}
export interface GoalProgress {
  current: number; target: number; pct: number; expected: number;
  paceDelta: number; daysLeft: number; weeksLeft: number;
}
