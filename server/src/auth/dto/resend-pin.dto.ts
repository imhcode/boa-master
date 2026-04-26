import { IsEmail } from 'class-validator';

export class ResendPinDto {
  @IsEmail()
  email: string;
}
