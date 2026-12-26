import { Routes } from '@angular/router';

const placeholder = () =>
  import('./features/placeholder/placeholder.component').then((m) => m.PlaceholderComponent);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'VeryCube',
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'timer',
    title: 'Timer · VeryCube',
    loadComponent: () => import('./features/timer/timer.component').then((m) => m.TimerComponent),
  },
  {
    path: 'solution',
    title: 'Solution · VeryCube',
    loadComponent: () =>
      import('./features/cube-editor/cube-editor.component').then((m) => m.CubeEditorComponent),
  },
  {
    path: 'tutorial',
    title: 'Tutorial · VeryCube',
    data: { title: 'Tutorial' },
    loadComponent: placeholder,
  },
  { path: 'editor', redirectTo: 'solution' },
  // The dev scan page is rendered by App itself; this only stops the router from rejecting its URL.
  { path: 'dev/scan', children: [] },
  { path: '**', redirectTo: '' },
];
