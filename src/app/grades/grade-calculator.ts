import { DecimalPipe } from '@angular/common';
import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { applyEach, form, FormField, FormRoot, max, min, schema } from '@angular/forms/signals';
import { GradeComponent } from '../core/models';
import { FieldErrors, showErrors } from '../shared/forms/field-errors';
import { courseStanding, GRADE_SCALE, neededFor, percentToGrade, withArticle } from './grades';

interface ScoresValue {
  /** One per grading part, in order; null while it isn't graded. */
  scores: (number | null)[];
}

const scoresSchema = schema<ScoresValue>((value) => {
  applyEach(value.scores, (score) => {
    const message = 'Enter a score from 0 to 100, or leave it empty.';
    min(score, 0, { message });
    max(score, 100, { message });
  });
});

/**
 * A course's grading parts: enter the scores you have, see where the course
 * stands, and what you need on the rest for the letter you want.
 */
@Component({
  selector: 'app-grade-calculator',
  imports: [FormRoot, FormField, FieldErrors, DecimalPipe],
  template: `
    <form class="form" [formRoot]="scoresForm">
      <table>
        <caption class="visually-hidden">
          Grading parts, their weights and your scores
        </caption>
        <thead>
          <tr>
            <th scope="col">Part</th>
            <th scope="col">Weight</th>
            <th scope="col">Your score (0–100)</th>
          </tr>
        </thead>
        <tbody>
          @for (part of parts(); track part.id; let i = $index) {
            <tr>
              <th scope="row">
                <label [for]="'score-' + part.id">{{ part.name }}</label>
              </th>
              <td>{{ part.weight }}%</td>
              <td>
                <input
                  [id]="'score-' + part.id"
                  type="number"
                  inputmode="decimal"
                  placeholder="Not graded"
                  [formField]="scoresForm.scores[i]"
                  [attr.aria-describedby]="'score-' + part.id + '-errors'"
                  [attr.aria-invalid]="showErrors(scoresForm.scores[i]())"
                />
                <app-field-errors
                  [id]="'score-' + part.id + '-errors'"
                  [state]="scoresForm.scores[i]()"
                />
              </td>
            </tr>
          }
        </tbody>
      </table>
      <div class="actions">
        <button type="submit">Save scores</button>
      </div>
      <p role="status" class="status">{{ announcement() }}</p>
    </form>

    <!-- From the saved scores, so it always matches what's stored. -->
    @let final = standing().final;
    @let soFar = standing().soFar;
    <p class="standing">
      @if (final !== null) {
        Final: <strong>{{ final | number: '1.0-1' }}%</strong>,
        <strong>{{ withArticle(grade(final).letter) }}</strong> ({{ grade(final).mk }}, GPA
        {{ grade(final).gpa | number: '1.2-2' }}).
      } @else if (soFar !== null) {
        So far: <strong>{{ soFar | number: '1.0-1' }}%</strong> on the graded
        {{ standing().gradedWeight }}% ({{ grade(soFar).letter }} if it stays like this), with
        {{ standing().openWeight }}% still to be graded.
      } @else {
        Nothing graded yet.
      }
    </p>

    @if (standing().openWeight > 0) {
      <div class="need">
        <label for="target-letter">What do I need for</label>
        <select id="target-letter" #letter (change)="target.set(letter.value)">
          @for (step of letters; track step.letter) {
            <option [value]="step.letter" [selected]="step.letter === target()">
              {{ step.letter }}
            </option>
          }
        </select>
        <p role="status">{{ neededText() }}</p>
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.75rem;
    }
    table {
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.375rem 1rem 0.375rem 0;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid var(--border);
    }
    tbody th {
      font-weight: 400;
    }
    td input {
      max-width: 8rem;
    }
    .standing,
    .need p {
      margin: 0;
    }
    .need {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .need p {
      flex-basis: 100%;
    }
    .status {
      min-height: 1.5em;
      margin: 0.5rem 0 0;
    }
  `,
})
export class GradeCalculator {
  readonly parts = input.required<GradeComponent[]>();
  /** The parts with the new scores, for the page to save. */
  readonly saved = output<GradeComponent[]>();

  /** Starts again from the saved scores whenever the parts change. */
  readonly #model = linkedSignal<ScoresValue>(() => ({ scores: this.parts().map((p) => p.score) }));

  readonly scoresForm = form(this.#model, scoresSchema, {
    submission: {
      action: async (submitted) => {
        const scores = submitted().value().scores;
        this.saved.emit(this.parts().map((part, i) => ({ ...part, score: scores[i] ?? null })));
        this.announcement.set('Scores saved.');
        return undefined;
      },
      onInvalid: (submitted) => {
        this.announcement.set('');
        submitted().errorSummary()[0]?.fieldTree().focusBoundControl();
      },
    },
  });

  readonly announcement = signal('');
  /** A– by default: a common goal, and one where the answer is usually interesting. */
  readonly target = signal('A–');

  protected readonly letters = GRADE_SCALE.filter((step) => step.letter !== 'F');
  protected readonly standing = computed(() => courseStanding(this.parts()));
  protected readonly grade = percentToGrade;
  protected readonly withArticle = withArticle;
  protected readonly showErrors = showErrors;

  protected readonly neededText = computed(() => {
    const step = GRADE_SCALE.find((s) => s.letter === this.target()) ?? GRADE_SCALE[0];
    const needed = neededFor(this.parts(), step);
    const grade = withArticle(step.letter);
    switch (needed.kind) {
      case 'reached':
        return `${capitalize(grade)} is certain, even with 0 on the rest.`;
      case 'impossible':
        return `${capitalize(grade)} is out of reach: not even 100 on the rest would be enough.`;
      case 'needs':
        return `For ${grade} you need an average of ${needed.average} on the ${this.standing().openWeight}% still to be graded.`;
    }
  });
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
