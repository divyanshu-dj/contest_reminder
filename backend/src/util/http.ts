import axios from 'axios';

// Never log third-party response bodies, URLs or credentials.
export const describeError = (error: unknown): string => {
    if (!axios.isAxiosError(error)) return 'Invalid data';
    return error.response ? 'HTTP ' + error.response.status : error.code ?? 'Request failed';
};
