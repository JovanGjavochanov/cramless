import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField } from '@angular/forms/signals';
import { Rating } from '../core/models';
import { RatingInput } from './rating-input';

/** Uses the rating the plain way, with two-way binding. */
@Component({
  imports: [RatingInput],
  template: `
    <app-rating-input
      label="How well do you know it?"
      lowLabel="don't know it yet"
      highLabel="know it well"
      [clearable]="clearable()"
      [(value)]="rating"
    />
  `,
})
class TwoWayHost {
  readonly rating = signal<Rating | null>(3);
  readonly clearable = signal(false);
}

/** Uses the rating as a Signal Forms field. */
@Component({
  imports: [RatingInput, FormField],
  template: `
    <app-rating-input
      [formField]="ratingForm.knowledge"
      label="How well do you know it?"
      lowLabel="don't know it yet"
      highLabel="know it well"
    />
  `,
})
class FormHost {
  readonly model = signal<{ knowledge: Rating | null }>({ knowledge: null });
  readonly ratingForm = form(this.model);
}

describe('RatingInput', () => {
  function radios(el: HTMLElement): HTMLInputElement[] {
    return [...el.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  }

  async function renderTwoWay() {
    const fixture = TestBed.createComponent(TwoWayHost);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('is a fieldset whose legend is the question, with five radios in one group', async () => {
    const { el } = await renderTwoWay();

    expect(el.querySelector('fieldset legend')?.textContent?.trim()).toBe(
      'How well do you know it?',
    );
    expect(radios(el).map((radio) => radio.value)).toEqual(['1', '2', '3', '4', '5']);
    expect(new Set(radios(el).map((radio) => radio.name)).size).toBe(1);
  });

  it('says what the ends of the scale mean in the labels of 1 and 5', async () => {
    const { el } = await renderTwoWay();
    const labels = [...el.querySelectorAll('label')].map((label) =>
      label.textContent?.replace(/\s+/g, ' ').trim(),
    );

    expect(labels).toEqual(["1, don't know it yet", '2', '3', '4', '5, know it well']);
  });

  it('shows the bound value as the checked radio', async () => {
    const { el } = await renderTwoWay();

    expect(radios(el).find((radio) => radio.checked)?.value).toBe('3');
  });

  it('writes the chosen number back to the parent', async () => {
    const { fixture, el } = await renderTwoWay();

    radios(el)[4].click();
    await fixture.whenStable();

    expect(fixture.componentInstance.rating()).toBe(5);
  });

  it('has a Clear button only when clearable, which sets the value to null', async () => {
    const { fixture, el } = await renderTwoWay();
    expect(el.querySelector('button')).toBeNull();

    fixture.componentInstance.clearable.set(true);
    await fixture.whenStable();
    el.querySelector('button')?.click();
    await fixture.whenStable();

    expect(fixture.componentInstance.rating()).toBeNull();
    expect(radios(el).some((radio) => radio.checked)).toBe(false);
    expect(el.querySelector('button')).toBeNull(); // nothing left to clear
  });

  it('gives two ratings on one page different group names', async () => {
    @Component({
      imports: [RatingInput],
      template: `
        <app-rating-input label="A" lowLabel="low" highLabel="high" />
        <app-rating-input label="B" lowLabel="low" highLabel="high" />
      `,
    })
    class TwoRatings {}
    const fixture = TestBed.createComponent(TwoRatings);
    await fixture.whenStable();

    const names = radios(fixture.nativeElement as HTMLElement).map((radio) => radio.name);
    expect(new Set(names).size).toBe(2); // otherwise choosing in one would clear the other
  });

  describe('as a Signal Forms field', () => {
    it('reads and writes the form value', async () => {
      const fixture = TestBed.createComponent(FormHost);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;

      radios(el)[1].click();
      await fixture.whenStable();
      expect(fixture.componentInstance.model().knowledge).toBe(2);

      fixture.componentInstance.ratingForm.knowledge().value.set(4);
      await fixture.whenStable();
      expect(radios(el).find((radio) => radio.checked)?.value).toBe('4');
    });

    it('can be focused by the form (used to jump to the first error)', async () => {
      const fixture = TestBed.createComponent(FormHost);
      const el = fixture.nativeElement as HTMLElement;
      document.body.append(el);
      await fixture.whenStable();

      fixture.componentInstance.ratingForm.knowledge().focusBoundControl();

      expect(document.activeElement).toBe(radios(el)[0]);
      el.remove();
    });

    it('marks the field touched when focus leaves it', async () => {
      const fixture = TestBed.createComponent(FormHost);
      await fixture.whenStable();

      radios(fixture.nativeElement as HTMLElement)[0].dispatchEvent(new Event('blur'));

      expect(fixture.componentInstance.ratingForm.knowledge().touched()).toBe(true);
    });
  });
});
