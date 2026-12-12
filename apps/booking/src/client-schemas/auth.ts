import { z } from 'zod';
import { validName, validPassword, PASSWORD_RULE_TEXT } from '@/lib/customer-rules';

export const signupSchema = z.object({
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .refine((n) => validName(n, { signup: true }), 'Use letters only in your name, no numbers.'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().refine((p) => validPassword(p), PASSWORD_RULE_TEXT),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const resetPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

export type SignupFormData = z.infer<typeof signupSchema>;
export type LoginFormData = z.infer<typeof loginSchema>;
export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;
