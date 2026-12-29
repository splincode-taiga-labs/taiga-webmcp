import {
    Component,
    Injectable,
    Injector,
    type OnInit,
    declareExperimentalWebMcpTool,
    inject,
    input,
    provideExperimentalWebMcpTools,
    signal,
} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {
    RouterLink,
    RouterOutlet,
    provideRouter,
    withAutoCleanupInjectors,
    withHashLocation,
} from '@angular/router';
import {tuiWebMcpFilterTool} from '@taiga-ui-labs/webmcp';

@Injectable({providedIn: 'root'})
class PendingOperation {
    readonly phase = signal<'idle' | 'pending' | 'canceled' | 'completed'>('idle');
    readonly value = signal('');
    readonly pendingCount = signal(0);
    private readonly pending: Array<() => void> = [];

    async run(query: string, signal?: AbortSignal): Promise<void> {
        this.phase.set('pending');
        await new Promise<void>((resolve) => {
            this.pending.push(resolve);
            this.pendingCount.set(this.pending.length);
        });

        if (signal?.aborted) {
            this.phase.set('canceled');
            signal.throwIfAborted();
        }

        this.value.set(query);
        this.phase.set('completed');
    }

    release(): void {
        const resume = this.pending.shift();

        this.pendingCount.set(this.pending.length);
        resume?.();
    }
}

const pendingTool = tuiWebMcpFilterTool({
    name: 'filterPendingRoute',
    description: 'Set a local fixture filter after the test releases it.',
    setQuery: (query, signal) => inject(PendingOperation).run(query, signal),
});

@Component({selector: 'app-pending-route', template: '<h1>Pending route</h1>'})
class PendingRoute {}

@Component({selector: 'app-home-route', template: '<h1>Home route</h1>'})
class HomeRoute {}

@Component({
    selector: 'app-instance-filter',
    template: '<output>{{ value() }}</output>',
})
class InstanceFilter implements OnInit {
    readonly toolName = input.required<string>();
    protected readonly value = signal('');
    private readonly injector = inject(Injector);

    ngOnInit(): void {
        void declareExperimentalWebMcpTool(
            tuiWebMcpFilterTool({
                name: this.toolName(),
                description: 'Set only this component’s local fixture filter.',
                setQuery: (query) => this.value.set(query),
            }),
            this.injector,
        );
    }
}

@Component({
    selector: 'app-lifecycle-fixture',
    imports: [InstanceFilter, RouterLink, RouterOutlet],
    template: `
        <a routerLink="/pending">Open pending route</a>
        <a routerLink="/">Return home</a>
        <output data-testid="phase">{{ operation.phase() }}</output>
        <output data-testid="pending-count">{{ operation.pendingCount() }}</output>
        <output data-testid="route-value">{{ operation.value() }}</output>
        <button
            type="button"
            (click)="operation.release()"
        >
            Release pending call
        </button>
        <router-outlet />

        <button
            type="button"
            (click)="showFirst.set(!showFirst())"
        >
            Toggle first component
        </button>
        @if (showFirst()) {
            <app-instance-filter
                data-testid="first-value"
                toolName="filterFirstComponent"
            />
        }
        <app-instance-filter
            data-testid="second-value"
            toolName="filterSecondComponent"
        />
    `,
})
class LifecycleFixture {
    protected readonly operation = inject(PendingOperation);
    protected readonly showFirst = signal(true);
}

bootstrapApplication(LifecycleFixture, {
    providers: [
        provideRouter(
            [
                {
                    path: 'agent-authorization',
                    loadComponent: () =>
                        import('./agent-authorization').then((m) => m.AgentAuthorization),
                },
                {path: '', component: HomeRoute},
                {
                    path: 'pending',
                    component: PendingRoute,
                    providers: [provideExperimentalWebMcpTools([pendingTool])],
                },
            ],
            withHashLocation(),
            withAutoCleanupInjectors(),
        ),
    ],
}).catch(console.error);
