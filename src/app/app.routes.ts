import { Routes } from '@angular/router';
import { unsavedBookingGuard } from './core/guards/unsaved.guard';
import { HomeComponent } from './features/home/home.component';
import { LaboratoriesComponent } from './features/laboratories/laboratories.component';

export const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'laboratories', component: LaboratoriesComponent },
  {
    path: 'laboratories/:id',
    canDeactivate: [unsavedBookingGuard],
    loadComponent: () =>
      import('./features/lab-details/lab-details.component').then((m) => m.LabDetailsComponent),
  },
  {
    path: 'joined',
    loadComponent: () =>
      import('./features/queue-joined/queue-joined.component').then((m) => m.QueueJoinedComponent),
  },
  {
    path: 'tracker',
    loadComponent: () =>
      import('./features/track-queue/track-queue.component').then((m) => m.TrackQueueComponent),
  },
  { path: '**', redirectTo: '' },
];
