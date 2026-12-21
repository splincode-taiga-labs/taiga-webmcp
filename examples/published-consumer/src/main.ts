import {
  Component,
  Injectable,
  computed,
  inject,
  provideExperimentalWebMcpTools,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {bootstrapApplication} from '@angular/platform-browser';
import {RouterLink, RouterOutlet, provideRouter, withAutoCleanupInjectors} from '@angular/router';
import {
  provideTaiga,
  TUI_ICON_RESOLVER,
  TuiRoot,
  TuiSelectLike,
  TuiTextfield,
  tuiItemsHandlersProvider,
} from '@taiga-ui/core';
import {TuiChevron, TuiDataListWrapper, TuiInputChip, TuiMultiSelect} from '@taiga-ui/kit';
import {tuiWebMcpMultiSelectionTool, tuiWebMcpReadTool} from '@taiga-ui-labs/webmcp';

const TEAMS = [
  {id: 'platform', label: 'Platform'},
  {id: 'design', label: 'Design Systems'},
  {id: 'operations', label: 'Operations'},
  {id: 'archive', label: 'Archive'},
];

@Injectable()
class TeamsState {
  readonly selectedIds = signal<readonly string[]>([]);
  readonly designAvailable = signal(true);
  readonly visible = computed(() =>
    TEAMS.filter(({id}) => id !== 'design' || this.designAvailable()),
  );
  readonly labels = computed(() => this.visible().map(({label}) => label));
  readonly allowed = computed(() => this.visible().filter(({id}) => id !== 'archive'));
  readonly selectedLabels = computed(() =>
    this.selectedIds().flatMap((id) =>
      this.allowed()
        .filter((team) => team.id === id)
        .map(({label}) => label),
    ),
  );

  setLabels(labels: readonly string[]): void {
    this.selectedIds.set(
      labels.flatMap((label) =>
        this.allowed()
          .filter((team) => team.label === label)
          .map(({id}) => id),
      ),
    );
  }

  removeDesign(): void {
    this.designAvailable.set(false);
    this.selectedIds.update((ids) => ids.filter((id) => id !== 'design'));
  }
}

const setTeams = tuiWebMcpMultiSelectionTool({
  name: 'setDemoTeams',
  description: 'Replace the selected teams in this local demo.',
  options: () => inject(TeamsState).allowed(),
  select: (ids) => inject(TeamsState).selectedIds.set(ids),
  maxSelection: 3,
});

const readTeams = tuiWebMcpReadTool({
  name: 'readDemoTeams',
  description: 'Read the selected team IDs and currently allowed demo options.',
  read: () => {
    const state = inject(TeamsState);
    return {selectedIds: state.selectedIds(), allowedIds: state.allowed().map(({id}) => id)};
  },
});

@Component({
  selector: 'app-teams',
  imports: [
    FormsModule,
    TuiTextfield,
    TuiChevron,
    TuiMultiSelect,
    TuiInputChip,
    TuiSelectLike,
    TuiDataListWrapper,
  ],
  providers: [
    tuiItemsHandlersProvider({
      disabledItemHandler: signal((value: unknown) => value === 'Archive'),
    }),
  ],
  template: `
    <h1>Teams</h1>
    <tui-textfield multi tuiChevron data-testid="teams-field">
      <input
        aria-label="Teams"
        placeholder="Choose teams"
        tuiInputChip
        tuiSelectLike
        [ngModel]="state.selectedLabels()"
        (ngModelChange)="state.setLabels($event)"
      />
      <tui-data-list-wrapper *tuiDropdown tuiMultiSelectGroup [items]="state.labels()" />
    </tui-textfield>
    <button type="button" (click)="state.removeDesign()">
      Remove Design Systems from available teams
    </button>
  `,
})
class Teams {
  protected readonly state = inject(TeamsState);
}

@Component({selector: 'app-home', template: '<h1>Home</h1>'})
class Home {}

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, TuiRoot],
  template: `
    <tui-root>
      <nav aria-label="Example">
        <a routerLink="/">Home</a>
        <a routerLink="/teams">Teams</a>
      </nav>
      <main>
        <router-outlet />
      </main>
    </tui-root>
  `,
})
class App {}

void bootstrapApplication(App, {
  providers: [
    provideTaiga(),
    {
      provide: TUI_ICON_RESOLVER,
      useValue: (name: string) => '/assets/icons/' + name.replace(/^@tui\./, '') + '.svg',
    },
    provideRouter(
      [
        {path: '', component: Home},
        {
          path: 'teams',
          component: Teams,
          providers: [
            TeamsState,
            provideExperimentalWebMcpTools([setTeams]),
            provideExperimentalWebMcpTools([readTeams]),
          ],
        },
      ],
      withAutoCleanupInjectors(),
    ),
  ],
});
