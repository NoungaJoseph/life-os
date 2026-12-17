import type { Metadata } from 'next';
import { AuthForm } from '../auth-form';

export const metadata: Metadata = { title: 'Create account', description: 'Create your MY LIFE OS account and start planning with purpose.' };
export default function SignupPage() { return <AuthForm mode="signup"/>; }
