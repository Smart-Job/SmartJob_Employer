import { HttpClient } from "@angular/common/http";
import { TokenService } from "./tokenService";
import { Observable } from "rxjs";
import { API_URL } from "../app.config";
import { ResponseBackend } from "../Models/response";
import { buildHeaders } from "./apiHeader";
import { UpdateCompanyRequest } from "../DTO/Request/updateCompanyRequest";

export class CompanyService {
    constructor(private http: HttpClient) {
    }

    apiUrl: string | undefined;
    idToken: string | undefined;
    tokenService: TokenService = new TokenService();

    updateCompanyInfo(request: UpdateCompanyRequest): Observable<ResponseBackend> {
        this.apiUrl = API_URL + 'employer/company';
        this.idToken = this.tokenService.getToken();
        return this.http.put<ResponseBackend>(this.apiUrl, request, { headers: buildHeaders(this.idToken) })
    }
}