import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';

type SetupTab = 'overview' | 'organization' | 'records' | 'packs';
type CustomField = { key: string; label: string; type: string; required: boolean; options: string[] };

@Component({
  standalone: true,
  selector: 'app-portfolio-config',
  imports: [CommonModule, FormsModule],
  template: `
    <main class="portfolio-config-page">
      <header class="page-header">
        <div><span class="eyebrow">Organization setup</span><h1>Portfolio setup</h1>
          <p class="subtitle">Organize projects, add the information your team tracks, and see results across your organization.</p>
        </div>
      </header>
      @if (message()) { <p class="notice" role="status">{{message()}}</p> }

      <nav class="setup-tabs" aria-label="Portfolio setup">
        <button [class.active]="tab() === 'overview'" (click)="tab.set('overview')">Overview</button>
        <button [class.active]="tab() === 'organization'" (click)="tab.set('organization')">Organization</button>
        <button [class.active]="tab() === 'records'" (click)="tab.set('records')">Custom records</button>
        <button [class.active]="tab() === 'packs'" (click)="tab.set('packs')">Industry packs</button>
      </nav>

      @if (tab() === 'overview') {
        <section class="getting-started">
          <div><span class="section-kicker">Getting started</span><h2>Set up the way your organization works</h2><p>Add departments and reporting dimensions first. You can assign them to projects as you create or update them.</p></div>
          <button class="btn-primary" (click)="tab.set('organization')">Set up organization <span aria-hidden="true">→</span></button>
        </section>
        <section class="config-card rollup-card">
          <div class="section-heading"><div><span class="section-kicker">Your portfolio</span><h2>Projects at a glance</h2><p>Compare projects by the way your organization is structured.</p></div>
            <div class="row"><label class="select-label">Group projects by<select [(ngModel)]="groupBy" (change)="loadRollup()"><option value="unit">Department / unit</option><option value="region">Region</option><option value="sector">Sector</option><option value="status">Status</option><option value="funding_source">Funding source</option><option value="business_unit">Business unit</option><option value="donor">Donor</option><option value="program">Program</option>@for (dimension of dimensions(); track dimension._id) {<option [value]="'dimension:' + dimension.key">{{dimension.name}}</option>}</select></label></div>
          </div>
          @if (rollup()?.rows?.length) {
            <div class="table-wrap"><table><thead><tr><th>Group</th><th>Projects</th><th>Active</th><th>Budget by currency</th></tr></thead><tbody>@for (r of rollup()?.rows ?? []; track r.key) {<tr><td>{{r.label}}</td><td>{{r.projects}}</td><td>{{r.active}}</td><td>@for (b of r.budgetByCurrency; track b.currency) {<span class="money">{{b.currency}} {{b.amount | number:'1.0-0'}}</span>}@if (!r.budgetByCurrency.length) { <span class="muted">—</span> }</td></tr>}</tbody></table></div>
          } @else {
            <div class="empty-state"><strong>No projects to roll up yet</strong><p>Create projects and assign an organization unit to see portfolio totals here.</p><a class="text-link" href="/projects">Go to projects <span aria-hidden="true">→</span></a></div>
          }
        </section>
        <div class="next-steps">
          <button class="next-step" (click)="tab.set('organization')"><span class="step-number">1</span><span><strong>Set up organization</strong><small>Add departments, regions and reporting dimensions.</small></span><span class="arrow">→</span></button>
          <button class="next-step" (click)="tab.set('records')"><span class="step-number">2</span><span><strong>Add custom records</strong><small>Track information that does not fit your existing project data.</small></span><span class="arrow">→</span></button>
          <button class="next-step" (click)="tab.set('packs')"><span class="step-number">3</span><span><strong>Use an industry pack</strong><small>Start with ready-made fields for your type of work.</small></span><span class="arrow">→</span></button>
        </div>
      }

      @if (tab() === 'organization') {
        <div class="tab-intro"><span class="section-kicker">Step 1</span><h2>Match Evidara to your organization</h2><p>Organization units help group project ownership. Reporting dimensions let you compare projects by things like vendor, funding source or business unit.</p></div>
        <div class="content-grid">
          <section class="config-card">
            <div class="section-heading"><div><h3>Departments and teams</h3><p>Add the units responsible for projects. You can assign a unit when creating a project.</p></div></div>
            <div class="form-row"><label>Name<input [(ngModel)]="unit.name" placeholder="e.g. Public Health Department"></label><label>Short code<input [(ngModel)]="unit.code" placeholder="e.g. health"></label><label>Type<select [(ngModel)]="unit.type"><option value="department">Department</option><option value="region">Region</option><option value="program">Program</option><option value="business_unit">Business unit</option><option value="team">Team</option></select></label></div>
            <button class="btn-primary" [disabled]="!unit.name.trim() || !unit.code.trim()" (click)="saveUnit()">Add organization unit</button>
            <ul class="item-list">@for (u of units(); track u._id) {<li><span><strong>{{u.name}}</strong><small>{{u.type | titlecase}} · {{u.code}}</small></span><span class="item-state">Active</span></li>} @empty {<li class="empty-line">No units yet. Add a department or team to get started.</li>}</ul>
          </section>
          <section class="config-card">
            <div class="section-heading"><div><h3>Reporting dimensions</h3><p>Use these optional labels to group and compare projects. Add suggested values or leave them open.</p></div></div>
            <div class="form-row"><label>Dimension name<input [(ngModel)]="dimension.name" placeholder="e.g. Funding source"></label><label>Values <span class="label-hint">comma separated, optional</span><input [(ngModel)]="dimension.valuesText" placeholder="National budget, Partner grant"></label></div>
            <button class="btn-primary" [disabled]="!dimension.name.trim()" (click)="saveDimension()">Add reporting dimension</button>
            <ul class="item-list">@for (d of dimensions(); track d._id) {<li><span><strong>{{d.name}}</strong><small>{{d.values?.length ? d.values.join(' · ') : 'Any value'}} · Used to group projects</small></span></li>} @empty {<li class="empty-line">No reporting dimensions yet.</li>}</ul>
          </section>
        </div>
      }

      @if (tab() === 'records') {
        <div class="tab-intro"><span class="section-kicker">Step 2</span><h2>Track your own information</h2><p>Create a record type, such as procurement, inspection or initiative. Choose fields in the form below; no code or JSON is needed.</p></div>
        <div class="content-grid">
          <section class="config-card">
            <div class="section-heading"><div><h3>Create a record type</h3><p>Examples: vendor assessment, service location or compliance check.</p></div></div>
            <div class="form-row"><label>What are you tracking?<input [(ngModel)]="entity.name" placeholder="e.g. Vendor assessment"></label><label>Short name<input [(ngModel)]="entity.key" placeholder="e.g. vendor_assessment"></label></div>
            <div class="field-builder-heading"><strong>Fields</strong><button type="button" class="btn-quiet" (click)="addField()">+ Add field</button></div>
            @for (field of entityFields; track $index; let i = $index) {
              <div class="field-row"><label>Field name<input [(ngModel)]="field.label" placeholder="e.g. Assessment date"></label><label>Answer type<select [(ngModel)]="field.type"><option value="text">Short text</option><option value="number">Number</option><option value="date">Date</option><option value="boolean">Yes / no</option><option value="select">Choose from a list</option></select></label><label class="required-toggle"><input type="checkbox" [(ngModel)]="field.required"> Required</label><button type="button" class="remove-field" aria-label="Remove field" (click)="removeField(i)">×</button>
                @if (field.type === 'select') {<label class="options-field">Choices <span class="label-hint">comma separated</span><input [(ngModel)]="field.optionsText" placeholder="Approved, In review, Rejected"></label>}
              </div>
            }
            <button class="btn-primary" [disabled]="!entity.name.trim() || !entity.key.trim() || !entityFields.length" (click)="saveEntity()">Create record type</button>
            <p class="helper-note">Every record keeps its owner, approval status and change history.</p>
          </section>
          <section class="config-card">
            <div class="section-heading"><div><h3>Your record types</h3><p>Select one to add records and review existing entries.</p></div></div>
            <ul class="item-list">@for (e of entities(); track e._id) {<li><button class="entity-select" [class.selected]="selectedEntity()?._id === e._id" (click)="selectEntity(e)"><strong>{{e.name}}</strong><small>{{e.fields.length}} fields</small></button><span class="item-state">{{e.key}}</span></li>} @empty {<li class="empty-line">No custom record types yet. Create one to begin.</li>}</ul>
            @if (selectedEntity(); as e) {
              <div class="record-entry"><h4>New {{e.name | lowercase}}</h4><label>Record name<input [(ngModel)]="record.title" placeholder="Give this record a name"></label>
                @for (f of e.fields; track f.key) { @if (f.type === 'select') {<label>{{f.label}}<select [(ngModel)]="record.values[f.key]"><option value="">Choose…</option>@for (o of f.options ?? []; track o) {<option [value]="o">{{o}}</option>}</select></label>} @else if (f.type === 'boolean') {<label class="required-toggle"><input type="checkbox" [(ngModel)]="record.values[f.key]"> {{f.label}}</label>} @else {<label>{{f.label}}<input [type]="inputType(f.type)" [(ngModel)]="record.values[f.key]" [required]="f.required"></label>} }
                <button class="btn-primary" [disabled]="!record.title.trim()" (click)="createRecord()">Save record</button>
                @if (records().length) {<div class="recent-records"><h4>Recent records</h4><ul class="item-list">@for (r of records(); track r._id) {<li><span><strong>{{r.title}}</strong><small>{{r.status | titlecase}} · {{r.createdAt | date:'mediumDate'}}</small></span></li>}</ul></div>}
              </div>
            }
            <a class="text-link workflow-link" href="/workflows">Set up approvals for custom records <span aria-hidden="true">→</span></a>
          </section>
        </div>
      }

      @if (tab() === 'packs') {
        <div class="tab-intro"><span class="section-kicker">Step 3</span><h2>Start with a template</h2><p>Industry packs add useful reporting dimensions and record types. You can change them after installing.</p></div>
        <div class="pack-grid">@for (p of packs(); track p.key) {<article class="config-card pack"><span class="pack-symbol" aria-hidden="true">{{p.key === 'public-sector' ? '◫' : p.key === 'corporate' ? '⌁' : '◎'}}</span><h3>{{p.name}}</h3><p>{{p.description}}</p><button class="btn-secondary" (click)="install(p.key)">Use this pack</button></article>}</div>
      }
    </main>
  `,
  styleUrl: './portfolio-config.component.scss',
})
export class PortfolioConfigComponent implements OnInit {
  tab = signal<SetupTab>('overview');
  units = signal<any[]>([]); dimensions = signal<any[]>([]); entities = signal<any[]>([]); packs = signal<any[]>([]); records = signal<any[]>([]); rollup = signal<any>(null); selectedEntity = signal<any>(null); message = signal('');
  groupBy = 'unit';
  unit: any = { name: '', code: '', type: 'department' };
  dimension: any = { name: '', valuesText: '' };
  entity: any = { name: '', key: '' };
  entityFields: Array<{ key: string; label: string; type: string; required: boolean; optionsText: string }> = [{ key: '', label: '', type: 'text', required: false, optionsText: '' }];
  record: any = { title: '', values: {} };

  constructor(private api: ApiService) {}
  ngOnInit() { this.reload(); }
  reload() { this.api.configurationUnits().subscribe(v => this.units.set(v)); this.api.configurationDimensions().subscribe(v => this.dimensions.set(v)); this.api.configurationEntities().subscribe(v => this.entities.set(v)); this.api.industryPacks().subscribe(v => this.packs.set(v)); this.loadRollup(); }
  loadRollup() { this.api.portfolioRollup(this.groupBy).subscribe(v => this.rollup.set(v)); }
  saveUnit() { this.api.saveConfigurationUnit(this.unit).subscribe({ next: () => { this.unit = { name: '', code: '', type: 'department' }; this.reload(); this.message.set('Organization unit added.'); }, error: e => this.message.set(e.error?.message ?? 'Could not add the organization unit.') }); }
  saveDimension() { const key = this.dimension.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); const values = this.dimension.valuesText.split(',').map((v: string) => v.trim()).filter(Boolean); this.api.saveConfigurationDimension({ name: this.dimension.name.trim(), key, values }).subscribe({ next: () => { this.dimension = { name: '', valuesText: '' }; this.reload(); this.message.set('Reporting dimension added.'); }, error: e => this.message.set(e.error?.message ?? 'Could not add the reporting dimension.') }); }
  addField() { this.entityFields.push({ key: '', label: '', type: 'text', required: false, optionsText: '' }); }
  removeField(index: number) { this.entityFields.splice(index, 1); this.entityFields = [...this.entityFields]; }
  saveEntity() {
    const fields: CustomField[] = this.entityFields.filter(f => f.label.trim()).map(f => ({ key: f.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), label: f.label.trim(), type: f.type, required: f.required, options: f.optionsText.split(',').map(v => v.trim()).filter(Boolean) }));
    this.api.saveConfigurationEntity({ name: this.entity.name.trim(), key: this.entity.key.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), fields }).subscribe({ next: () => { this.entity = { name: '', key: '' }; this.entityFields = [{ key: '', label: '', type: 'text', required: false, optionsText: '' }]; this.reload(); this.message.set('Custom record type created.'); }, error: e => this.message.set(e.error?.message ?? 'Could not create the record type.') });
  }
  selectEntity(entity: any) { this.selectedEntity.set(entity); this.record = { title: '', values: {} }; this.api.configurationRecords(entity._id).subscribe(v => this.records.set(v)); }
  createRecord() { const e = this.selectedEntity(); if (!e) return; const values = { ...this.record.values }; for (const f of e.fields) if (f.type === 'number' && values[f.key] !== '' && values[f.key] !== undefined) values[f.key] = Number(values[f.key]); this.api.createConfigurationRecord(e._id, { title: this.record.title.trim(), values }).subscribe({ next: () => { this.record = { title: '', values: {} }; this.api.configurationRecords(e._id).subscribe(v => this.records.set(v)); this.message.set('Record saved.'); }, error: err => this.message.set(err.error?.message ?? 'Could not save the record.') }); }
  install(key: string) { this.api.installIndustryPack(key).subscribe({ next: () => { this.reload(); this.message.set('Industry pack added.'); this.tab.set('records'); }, error: e => this.message.set(e.error?.message ?? 'Could not install this industry pack.') }); }
  inputType(type: string) { return type === 'date' ? 'date' : type === 'number' ? 'number' : 'text'; }
}
