import { z } from 'zod'

const passwordSchema = z
  .string()
  .min(8, 'At least 8 characters')
  .max(128, 'Maximum 128 characters')
  .regex(/[A-Z]/, 'Must contain an uppercase letter')
  .regex(/\d/, 'Must contain a number')
  .regex(/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/, 'Must contain a special character')

export const loginSchema = z.object({
  email: z.string().email('Invalid email address').toLowerCase().trim(),
  password: z.string().min(1, 'Password is required'),
})

export const registerSchema = z
  .object({
    full_name: z
      .string()
      .min(2, 'At least 2 characters')
      .max(100, 'Maximum 100 characters')
      .regex(/^[a-zA-Z\s'\-\.]+$/, 'Name can only contain letters and spaces'),
    email: z.string().email('Invalid email address').toLowerCase().trim(),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export const reviewSchema = z.object({
  rating: z.number().min(1).max(5),
  title: z.string().max(200).optional(),
  content: z.string().min(10, 'At least 10 characters').max(5000, 'Maximum 5000 characters'),
})

export const productCreateSchema = z.object({
  name: z.string().min(2).max(500),
  description: z.string().max(5000).optional(),
  brand: z.string().max(200).optional(),
  base_price: z.number().min(0),
  category_id: z.string().uuid().optional(),
})

export type LoginFormData = z.infer<typeof loginSchema>
export type RegisterFormData = z.infer<typeof registerSchema>
export type ReviewFormData = z.infer<typeof reviewSchema>
export type ProductCreateFormData = z.infer<typeof productCreateSchema>
