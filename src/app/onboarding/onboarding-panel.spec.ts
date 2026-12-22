import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { AvailabilityStore } from '../availability/availability-store';
import { CourseStore } from '../courses/course-store';
import { ProjectStore } from '../projects/project-store';
import { TimetableStore } from '../timetable/timetable-store';
import { OnboardingPanel, PRESET_URL } from './onboarding-panel';

describe('OnboardingPanel', () => {
  let fixture: ComponentFixture<OnboardingPanel>;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      // A fake backend: requests wait until the test answers them.
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OnboardingPanel);
    // tick(), not whenStable(): whenStable waits for the open request, which only
    // ends when a test answers it.
    TestBed.tick();
  });

  afterEach(() => {
    http.verify(); // no request was left unanswered or made twice
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function button(): HTMLButtonElement {
    const found = (fixture.nativeElement as HTMLElement).querySelector('button');
    if (!found) {
      throw new Error('no button');
    }
    return found;
  }

  async function answer(body: object): Promise<void> {
    http.expectOne(PRESET_URL).flush(body);
    await fixture.whenStable();
  }

  it('shows a loading message while the preset downloads', () => {
    expect(text()).toContain('Loading the preset…');
    http.expectOne(PRESET_URL); // answered by nobody, which is the point
  });

  it('lists the preset courses and adds them when chosen', async () => {
    await answer(structuredClone(presetFile));
    let started = false;
    fixture.componentInstance.started.subscribe(() => (started = true));

    expect(text()).toContain('Databases 2 CSCI-3511');
    expect(button().textContent).toContain('Start with these 5 courses');

    button().click();

    expect(TestBed.inject(CourseStore).courses()).toHaveLength(5);
    expect(
      TestBed.inject(ProjectStore)
        .projects()
        .map((p) => p.id),
    ).toEqual(['ip-cramless']);
    expect(TestBed.inject(AvailabilityStore).calendar()[0].name).toBe('St. Clement of Ohrid');
    expect(TestBed.inject(TimetableStore).classes()).toHaveLength(8);
    expect(started).toBe(true);
  });

  it('shows what is wrong when the file fails the validator', async () => {
    await answer({ ...structuredClone(presetFile), version: 2 });

    expect(text()).toContain("The preset couldn't be loaded.");
    expect(text()).toContain('version: expected 1');
    expect(TestBed.inject(CourseStore).courses()).toEqual([]);
  });

  it('offers a retry after a network error, and the retry can succeed', async () => {
    http.expectOne(PRESET_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(text()).toContain('Check your connection and try again.');

    button().click(); // "Try again"
    TestBed.tick(); // the reload sends a new request
    await answer(structuredClone(presetFile));

    expect(text()).toContain('Start with these 5 courses');
  });
});
