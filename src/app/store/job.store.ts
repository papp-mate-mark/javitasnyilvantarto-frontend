import { signalStore, withState, withMethods, patchState } from '@ngrx/signals';
import PageResponse from '../model/page-response';
import JobSearchResponse from '../model/job-search-response';
import {
  createInitialValidationState,
  ValidationState,
  withValidationOperations,
} from '../service/form-validation';
import { ValidationFieldError } from '../model/validation-field-error';

interface JobState extends ValidationState<ValidationFieldError> {
  jobs: PageResponse<JobSearchResponse>;
  jobsLoading: boolean;
}

const initialState: JobState = {
  jobs: {} as PageResponse<JobSearchResponse>,
  jobsLoading: false,
  ...createInitialValidationState<ValidationFieldError>(),
};
export const JobStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withValidationOperations<ValidationFieldError>(),
  withMethods((store) => ({
    setJobs(jobs: PageResponse<JobSearchResponse>) {
      patchState(store, { jobs });
    },
    setJobsLoading(jobsLoading: boolean) {
      patchState(store, { jobsLoading });
    },
  }))
);
