import { Course } from '../core/models';
import { countdownText, nextExam } from './next-exam';

function course(id: string, exam: { date: string; start: string } | null): Course {
  return {
    id,
    code: id.toUpperCase(),
    name: `Course ${id}`,
    ects: 6,
    hoursPerDay: 2,
    exam,
    topics: [],
    gradeComponents: [],
    assessment: { knowledge: 3, difficulty: 3 },
  };
}

describe('nextExam', () => {
  const today = '2026-12-12';

  it('is null with no courses', () => {
    expect(nextExam([], today)).toBeNull();
  });

  it('is null when no course has an exam date', () => {
    expect(nextExam([course('a', null)], today)).toBeNull();
  });

  it('picks the earliest exam and counts the days to it', () => {
    const result = nextExam(
      [
        course('late', { date: '2027-01-20', start: '09:00' }),
        course('none', null),
        course('soon', { date: '2026-12-19', start: '10:00' }),
      ],
      today,
    );
    expect(result?.course.id).toBe('soon');
    expect(result?.daysLeft).toBe(7);
  });

  it('skips exams that are over', () => {
    const result = nextExam(
      [
        course('past', { date: '2026-12-11', start: '09:00' }),
        course('future', { date: '2027-01-18', start: '09:00' }),
      ],
      today,
    );
    expect(result?.course.id).toBe('future');
  });

  it('counts an exam today as 0 days left', () => {
    const result = nextExam([course('now', { date: today, start: '09:00' })], today);
    expect(result?.daysLeft).toBe(0);
  });

  it('breaks a tie on the same day by start time', () => {
    const result = nextExam(
      [
        course('afternoon', { date: '2027-01-18', start: '14:00' }),
        course('morning', { date: '2027-01-18', start: '09:00' }),
      ],
      today,
    );
    expect(result?.course.id).toBe('morning');
  });
});

describe('countdownText', () => {
  it.each([
    [0, 'today'],
    [1, 'tomorrow'],
    [9, 'in 9 days'],
  ])('%i days left reads "%s"', (days, expected) => {
    expect(countdownText(days)).toBe(expected);
  });
});
