import { DatePipe, DecimalPipe, NgClass } from '@angular/common';
import { Component, OnInit, computed, signal, AfterViewInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { DashboardOverview, Project, WorkflowSummary } from '../../core/models';
import { canManageProjects } from '../../core/roles';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe, DecimalPipe, NgClass],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit, AfterViewInit {
  projects        = signal<Project[]>([]);
  organizationUnits = signal<any[]>([]);
  overview        = signal<DashboardOverview | null>(null);
  /**
   * True until the first overview response lands. Without this the KPI strip is
   * simply absent on first paint and then pops in, which reads as an empty
   * account for the first second of every session.
   */
  overviewLoading = signal(true);
  workflowSummary = signal<WorkflowSummary | null>(null);
  myTasks         = signal<any[]>([]);
  showForm        = signal(false);
  saving          = signal(false);
  animated        = signal(false);

  readonly greeting = computed(() => {
    const h    = new Date().getHours();
    const name = this.auth.user()?.name?.split(' ')[0] ?? '';
    if (h < 12) return `Good morning${name ? ', ' + name : ''}`;
    if (h < 17) return `Good afternoon${name ? ', ' + name : ''}`;
    return `Good evening${name ? ', ' + name : ''}`;
  });

  readonly roleExperience = computed(() => {
    const role = this.auth.user()?.role;
    const profiles: Record<string, { title: string; summary: string; links: Array<{ label: string; route: string }> }> = {
      owner: { title: 'Organization overview', summary: 'Review portfolio performance, financial exposure and pending decisions.', links: [{ label: 'Portfolio rollups', route: '/portfolio-config' }, { label: 'Audit history', route: '/audit' }, { label: 'Approvals', route: '/workflows' }] },
      admin: { title: 'Operations overview', summary: 'Keep teams, projects and approval processes moving.', links: [{ label: 'Projects', route: '/projects' }, { label: 'Approvals', route: '/workflows' }, { label: 'Portfolio setup', route: '/portfolio-config' }] },
      me_officer: { title: 'Analysis & reporting', summary: 'Check results, data quality and reporting deadlines.', links: [{ label: 'Reporting periods', route: '/reporting' }, { label: 'Insights', route: '/insights' }, { label: 'Data collection', route: '/data-collection' }] },
      finance: { title: 'Finance operations', summary: 'Monitor budgets, funding exposure and items awaiting financial review.', links: [{ label: 'Budget tracking', route: '/budget' }, { label: 'Grants', route: '/grants' }, { label: 'Approvals', route: '/workflows' }] },
      field_officer: { title: 'Field operations', summary: 'Capture evidence, resolve assigned tasks and follow up on implementation.', links: [{ label: 'Field collection', route: '/field-collect' }, { label: 'My approvals', route: '/workflows' }, { label: 'Map', route: '/map' }] },
      viewer: { title: 'Portfolio reader', summary: 'Review project progress, results and published reports.', links: [{ label: 'Projects', route: '/projects' }, { label: 'Reports', route: '/reports/donor' }] },
    };
    return profiles[role ?? 'viewer'] ?? profiles['viewer'];
  });

  readonly today = new Date();

  // Project status breakdown from all projects
  readonly projectStatusCounts = computed((): Record<string, number> => {
    const counts = this.overview()?.projectStatusCounts ?? {};
    return {
      active:    counts['active']    ?? 0,
      completed: counts['completed'] ?? 0,
      paused:    counts['paused']    ?? 0,
      draft:     counts['draft']     ?? 0,
      total:     this.overview()?.counts.projects ?? 0,
    };
  });

  /**
   * The dashboard is a summary: it shows the handful of active projects
   * ending soonest and leaves the full portfolio to the Projects page.
   */
  readonly featuredProjects = computed(() => {
    const endOf = (p: { endDate?: string }) => (p.endDate ? new Date(p.endDate).getTime() : Number.MAX_SAFE_INTEGER);
    const active = this.projects().filter(p => p.status === 'active').sort((a, b) => endOf(a) - endOf(b));
    return (active.length ? active : this.projects()).slice(0, 6);
  });

  readonly projectsDueSoon = computed(() =>
    this.projects()
      .filter(p => p.status === 'active')
      .map(p => ({ ...p, daysRemaining: this.getProjectDaysRemaining(p) }))
      .filter(p => p.daysRemaining !== null && p.daysRemaining <= 30)
      .sort((a, b) => (a.daysRemaining ?? 0) - (b.daysRemaining ?? 0))
      .slice(0, 5),
  );

  readonly qualityAlerts = computed(() =>
    (this.overview()?.qualityAlerts ?? []).slice(0, 6)
  );

  readonly pendingTaskCount = computed(() => this.myTasks().length);

  // Indicator achievement ring data
  readonly indicatorTotal = computed(() => {
    const ia = this.overview()?.indicatorAchievement;
    if (!ia) return 0;
    return ia.onTarget + ia.atRisk + ia.critical + ia.noData;
  });

  readonly indicatorOnTargetPct = computed(() => {
    const total = this.indicatorTotal();
    if (!total) return 0;
    return Math.round(((this.overview()?.indicatorAchievement?.onTarget ?? 0) / total) * 100);
  });

  // Grant burn rate ring
  readonly burnRateClass = computed(() => {
    const r = this.overview()?.grants?.burnRate ?? 0;
    if (r >= 90) return 'burn-critical';
    if (r >= 75) return 'burn-warning';
    return 'burn-ok';
  });

  form = { name: '', donor: '', description: '', startDate: '', endDate: '', orgUnitId: '' };

  constructor(
    private readonly api: ApiService,
    readonly auth: AuthService,
  ) {}

  get canCreateProjects() {
    return canManageProjects(this.auth.user()?.role ?? 'viewer');
  }

  getRingDash(value: number, total: number, r = 28): string {
    const circumference = 2 * Math.PI * r;
    const filled = total > 0 ? (value / total) * circumference : 0;
    return `${filled.toFixed(2)} ${(circumference - filled).toFixed(2)}`;
  }

  getStatusPct(value: number, total: number): number {
    return total > 0 ? Math.round((value / total) * 100) : 0;
  }

  ngOnInit() { this.reload(); this.api.configurationUnits().subscribe(v => this.organizationUnits.set(v)); }

  ngAfterViewInit() {
    requestAnimationFrame(() => setTimeout(() => this.animated.set(true), 60));
  }

  reload() {
    this.api.projects().subscribe((res: any) =>
      this.projects.set(Array.isArray(res) ? res : (res.data ?? []))
    );
    this.overviewLoading.set(true);
    this.api.dashboardOverview().subscribe({
      next:  o => { this.overview.set(o); this.overviewLoading.set(false); },
      error: () => { this.overview.set(null); this.overviewLoading.set(false); },
    });
    this.api.workflowSummary().subscribe({
      next:  s => this.workflowSummary.set(s),
      error: () => {},
    });
    this.api.myWorkflowTasks().subscribe({
      next:  t => this.myTasks.set(t),
      error: () => {},
    });
  }

  getProjectDaysRemaining(project: Project) {
    if (!project.endDate) return null;
    const diff = Math.ceil((new Date(project.endDate).getTime() - Date.now()) / 86400000);
    return diff >= 0 ? diff : 0;
  }

  formatCurrency(amount: number, currency = 'USD'): string {
    if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
    if (amount >= 1_000)     return `$${(amount / 1_000).toFixed(0)}K`;
    return `$${amount.toLocaleString()}`;
  }

  toggleForm() { this.showForm.update(v => !v); }

  createProject() {
    this.saving.set(true);
    this.api.createProject({
      name:        this.form.name,
      donor:       this.form.donor       || undefined,
      description: this.form.description || undefined,
      startDate:   this.form.startDate   || undefined,
      endDate:     this.form.endDate     || undefined,
      orgUnitId:   this.form.orgUnitId   || undefined,
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.showForm.set(false);
        this.form = { name: '', donor: '', description: '', startDate: '', endDate: '', orgUnitId: '' };
        this.reload();
      },
      error: () => this.saving.set(false),
    });
  }
}
