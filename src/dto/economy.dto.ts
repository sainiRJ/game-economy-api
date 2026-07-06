import { IsInt, IsPositive, IsString, IsNotEmpty } from 'class-validator';

export class CreditDto {
  @IsInt({ message: 'Amount must be an integer' })
  @IsPositive({ message: 'Amount must be greater than zero' })
  amount!: number;

  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class PurchaseDto {
  @IsString()
  @IsNotEmpty()
  itemId!: string;

  @IsInt({ message: 'Price must be an integer' })
  @IsPositive({ message: 'Price must be greater than zero' })
  price!: number;
}

export class ClaimRewardDto {
  @IsString()
  @IsNotEmpty()
  playerId!: string;
}