import { TestBed } from '@angular/core/testing';
import { FeatureFlagsService } from '../../core/feature-flags.service';
import { FeatureFlag } from '../../core/models';
import { FeatureFlagsPage } from './feature-flags-page';

const FLAGS: FeatureFlag[] = [
  { name: 'account-deletion', enabled: true },
  { name: 'savings-history-reset', enabled: false },
];

// Let the constructor's async load() settle before asserting.
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('FeatureFlagsPage', () => {
  let setFlagCalls: [string, boolean][];
  let page: FeatureFlagsPage;

  beforeEach(async () => {
    setFlagCalls = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FeatureFlagsService,
          useValue: {
            listFlags: () => Promise.resolve(FLAGS.map((f) => ({ ...f }))),
            setFlag: (name: string, enabled: boolean) => {
              setFlagCalls.push([name, enabled]);
              return Promise.resolve({ name, enabled });
            },
          },
        },
      ],
    });
    page = TestBed.runInInjectionContext(() => new FeatureFlagsPage());
    await flush();
  });

  it('humanises the flag name for the row title', () => {
    expect(page.title('account-deletion')).toBe('Account deletion');
    expect(page.title('savings-history-reset')).toBe('Savings history reset');
  });

  it('loads a row per flag from the service', () => {
    expect(page.loading()).toBe(false);
    expect(page.flags()).toEqual([
      { name: 'account-deletion', enabled: true },
      { name: 'savings-history-reset', enabled: false },
    ]);
  });

  it('toggling a flag calls setFlag with the flipped state and reflects the result', async () => {
    await page.toggle(page.flags()[0]);
    expect(setFlagCalls).toEqual([['account-deletion', false]]);
    expect(page.flags()[0]).toEqual({ name: 'account-deletion', enabled: false });
  });
});
