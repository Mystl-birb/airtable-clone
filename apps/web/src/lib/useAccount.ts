import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { browserApi } from './api';

// Lesson 19b: the account page's three saves. The logged-in user comes from the SERVER (app/account/layout.tsx asks
// the API), so after a save router.refresh() re-runs the server parts: the page, the avatar letter and the account
// menu all show the new name / email.

// The API's own message when it sent one (wrong password, email taken), else a general one
function failure(body: unknown, fallback: string) {
  const message = (body as { message?: unknown } | null)?.message;
  return new Error(typeof message === 'string' ? message : fallback);
}

export function useUpdateName() {
  const router = useRouter();
  return useMutation({
    mutationFn: async (body: { firstName: string; lastName: string }) => {
      const res = await browserApi.auth.updateName({ body });
      if (res.status !== 200) throw failure(res.body, 'Could not save your name. Please try again.');
    },
    onSuccess: () => router.refresh(),
  });
}

export function useUpdateEmail() {
  const router = useRouter();
  return useMutation({
    mutationFn: async (body: { email: string; password: string }) => {
      const res = await browserApi.auth.updateEmail({ body });
      if (res.status !== 200) throw failure(res.body, 'Could not save your email. Please try again.');
    },
    onSuccess: () => router.refresh(),
  });
}

export function useUpdatePassword() {
  return useMutation({
    mutationFn: async (body: { newPassword: string; password: string }) => {
      const res = await browserApi.auth.updatePassword({ body });
      if (res.status !== 200) throw failure(res.body, 'Could not save your password. Please try again.');
    },
  });
}