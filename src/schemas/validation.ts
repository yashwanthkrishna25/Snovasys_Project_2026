import { z } from 'zod';
import { EVENT_CATEGORIES } from '@/types/domain';

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(2, 'Enter your email address or username')
    .refine(
      (val) => val.toLowerCase() === 'yash' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      'Please enter a valid email address or username'
    ),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(80, 'Full name is too long'),
    email: z.string().trim().email('Please enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(80, 'Display name is too long'),
  photoURL: z
    .string()
    .trim()
    .refine(
      (val) => !val || val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:image/'),
      'Enter a valid URL or upload an image'
    )
    .optional(),
  phone: z.string().trim().max(24).optional(),
  defaultCity: z.string().trim().max(60).optional(),
  organizationBio: z.string().trim().max(400).optional(),
});

export const eventFormSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z
    .string()
    .trim()
    .min(20, 'Description must be at least 20 characters')
    .max(3000),
  category: z.enum(EVENT_CATEGORIES as [string, ...string[]]),
  coverImage: z
    .string()
    .trim()
    .refine(
      (val) =>
        val.startsWith('https://') || val.startsWith('http://') || val.startsWith('data:image/'),
      'Provide a valid image URL or upload an event photo'
    ),
  venue: z.string().trim().min(2, 'Venue is required').max(120),
  city: z.string().trim().min(2, 'City is required').max(80),
  country: z.string().trim().min(2, 'Country is required').max(80),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm time format'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm time format'),
  pricePerSeat: z.coerce
    .number()
    .min(0, 'Price cannot be negative')
    .max(500000, 'Price is too high')
    .default(499),
  currency: z.enum(['INR', 'USD', 'EUR']).default('INR'),
  highlightsText: z.string().max(400).optional(),
  capacity: z.coerce
    .number()
    .int('Capacity must be a whole number')
    .min(1, 'Capacity must be at least 1')
    .max(100000, 'Capacity cannot exceed 100,000'),
  bookingCloseDate: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Use YYYY-MM-DD close date')
    .optional(),
  bookingCloseTime: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{2}:\d{2}$/.test(v), 'Use HH:mm close time')
    .optional(),
  status: z.enum(['draft', 'published', 'closed']).default('published'),
});

export const seatQuantitySchema = z
  .number()
  .int('Seat count must be a whole number')
  .min(1, 'Select at least 1 seat')
  .max(500, 'Maximum 500 seats per hold request');
