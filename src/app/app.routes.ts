import {Routes} from '@angular/router';
import {LoginComponent} from './Components/Auth/login/login.component';
import {RegisterComponent} from './Components/Auth/register/register.component';
import {HomeComponent} from './Components/Home/home/home.component';
import {UpdateCompanyInfoComponent} from './Components/Company/update-company-info/update-company-info.component';

// Khai báo route của dự án mới tại đây, theo đúng kiểu của dự án cũ.
export const routes: Routes = [
  {path: 'login', component: LoginComponent},
  {path: 'register', component: RegisterComponent},
  {path: 'home', component: HomeComponent},
  {path: 'update-company-info', component: UpdateCompanyInfoComponent},
  {path: '', redirectTo: '/login', pathMatch: 'full'},
];
