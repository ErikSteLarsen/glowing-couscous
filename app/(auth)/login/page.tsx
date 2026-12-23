import { passwordResetService } from '@/lib/password-reset-service';
import { LoginForm } from './LoginForm';

export default function LoginPage() {
  return <LoginForm resetEmailAvailable={passwordResetService.isConfigured()} />;
}
