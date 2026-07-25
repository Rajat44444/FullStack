import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EmployeeProfile } from './employee.models';
import { EmployeeService } from './employee.service';
import { User } from '../auth.models';

@Component({ selector: 'app-employee', imports: [CommonModule, ReactiveFormsModule, RouterLink], templateUrl: './employee.component.html', styleUrl: './employee.component.css' })
export class EmployeeComponent implements OnInit {
  employees: EmployeeProfile[] = [];
  managers: User[] = [];
  users: User[] = [];
  userSearchText = '';
  managerSearchText = '';
  private userSearchTimer: ReturnType<typeof setTimeout> | undefined;
  private managerSearchTimer: ReturnType<typeof setTimeout> | undefined;
  selectedId: number | null = null;
  message = '';
  isError = false;
  private readonly formBuilder = inject(FormBuilder);
  readonly form = this.formBuilder.nonNullable.group({
    userId: [''],
    employeeCode: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9-]{3,20}$/)]],
    department: ['', [Validators.required, Validators.minLength(2)]],
    designation: ['', [Validators.required, Validators.minLength(2)]],
    phone: [''],
    managerId: [''],
    employmentStatus: ['active' as 'active' | 'inactive'],
  });

  constructor(private readonly employeeService: EmployeeService) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.employeeService.list().subscribe({
      next: ({ employees }) => this.employees = employees,
      error: (error) => this.showError(error.error?.error || 'Unable to load employee profiles'),
    });
  }

  searchManagers(search: string): void {
    this.managerSearchText = search;
    clearTimeout(this.managerSearchTimer);
    if (search.trim().length < 2) { this.managers = []; return; }
    this.managerSearchTimer = setTimeout(() => this.employeeService.managers(search).subscribe({
      next: ({ managers }) => this.managers = managers,
      error: (error) => this.showError(error.error?.error || 'Unable to load managers'),
    }), 300);
  }

  searchUsers(search: string): void {
    this.userSearchText = search;
    clearTimeout(this.userSearchTimer);
    if (search.trim().length < 2) { this.users = []; return; }
    this.userSearchTimer = setTimeout(() => this.employeeService.users(search).subscribe({
      next: ({ users }) => this.users = users,
      error: (error) => this.showError(error.error?.error || 'Unable to load users'),
    }), 300);
  }

  selectUser(user: User): void {
    this.form.controls.userId.setValue(String(user.id));
    this.userSearchText = `${user.name} (${user.email})`;
    this.users = [];
  }

  selectManager(manager: User): void {
    this.form.controls.managerId.setValue(String(manager.id));
    this.managerSearchText = `${manager.name} (${manager.email})`;
    this.managers = [];
  }

  edit(employee: EmployeeProfile): void {
    this.selectedId = employee.id;
    this.form.patchValue({
      userId: String(employee.userId), employeeCode: employee.employeeCode, department: employee.department,
      designation: employee.designation, phone: employee.phone || '', managerId: employee.managerId ? String(employee.managerId) : '', employmentStatus: employee.employmentStatus,
    });
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const request = this.selectedId ? this.employeeService.update(this.selectedId, this.form.getRawValue()) : this.employeeService.create(this.form.getRawValue());
    request.subscribe({
      next: () => { this.isError = false; this.message = this.selectedId ? 'Employee profile updated.' : 'Employee profile created.'; this.reset(); this.load(); },
      error: (error) => this.showError(error.error?.error || 'Unable to save employee profile'),
    });
  }

  deactivate(employee: EmployeeProfile): void {
    this.employeeService.deactivate(employee.id).subscribe({
      next: () => { this.message = 'Employee profile deactivated.'; this.load(); },
      error: (error) => this.showError(error.error?.error || 'Unable to deactivate employee profile'),
    });
  }

  reset(): void { this.selectedId = null; this.userSearchText = ''; this.managerSearchText = ''; this.users = []; this.managers = []; this.form.reset({ userId: '', employeeCode: '', department: '', designation: '', phone: '', managerId: '', employmentStatus: 'active' }); }
  private showError(message: string): void { this.isError = true; this.message = message; }
}
