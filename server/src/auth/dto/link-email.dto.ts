import { IsEmail, IsString, MinLength } from 'class-validator';

export class LinkEmailDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;
}
