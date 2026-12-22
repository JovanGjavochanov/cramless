import { GradeComponent } from '../../core/models';
import { gradingFormValue, gradingFromForm, weightSum } from './grading-form';

const parts: GradeComponent[] = [
  { id: 'midterm', name: 'Midterm', weight: 40, score: 80 },
  { id: 'final', name: 'Final', weight: 60, score: null },
];

describe('grading form values', () => {
  it('starts from the parts, or from one empty row', () => {
    expect(gradingFormValue(parts).parts.map((p) => p.name)).toEqual(['Midterm', 'Final']);
    expect(gradingFormValue([]).parts).toMatchObject([{ name: '', weight: null }]);
  });

  it('keeps each score with its part when another one is removed or added', () => {
    const value = {
      parts: [
        { id: 'new', name: ' Project ', weight: 50 },
        { id: 'midterm', name: 'Midterm exam', weight: 50 },
      ],
    };

    expect(gradingFromForm(value, parts)).toEqual([
      { id: 'new', name: 'Project', weight: 50, score: null },
      { id: 'midterm', name: 'Midterm exam', weight: 50, score: 80 },
    ]);
  });

  it('adds up weights that are not whole numbers without decimal errors', () => {
    const row = (weight: number | null) => ({ id: 'x', name: 'x', weight });

    expect(weightSum([row(33.3), row(33.3), row(33.4)])).toBe(100);
    expect(weightSum([row(40), row(null)])).toBe(40);
  });
});
