import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { User } from '../../users/user.entity';
import { BusinessImage } from './business-image.entity';

export enum BusinessSector {
  COMMERCE = 'commerce',
  TECH = 'tech',
  AGRICULTURE = 'agriculture',
  RESTAURATION = 'restauration',
  SERVICES = 'services',
  INDUSTRIE = 'industrie',
}

export enum BusinessType {
  DIGITAL = 'digital',
  PHYSICAL = 'physical',
  HYBRID = 'hybrid',
}

export enum BusinessStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  PUBLISHED = 'published',
  SOLD = 'sold',
  ARCHIVED = 'archived',
}

@Entity('businesses')
@Index(['country', 'sector', 'status'])
export class Business {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  sellerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sellerId' })
  seller: User;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column()
  country: string;

  @Column()
  city: string;

  @Column({ type: 'enum', enum: BusinessSector })
  sector: BusinessSector;

  @Column({ type: 'enum', enum: BusinessType })
  businessType: BusinessType;

  @Column({ type: 'int' })
  foundedYear: number;

  @Column({ type: 'int' })
  employees: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  annualRevenue: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  netProfit: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  askingPrice: number;

  @Column({ type: 'text' })
  reasonForSale: string;

  @Column({ type: 'enum', enum: BusinessStatus, default: BusinessStatus.DRAFT })
  status: BusinessStatus;

  @Column({ default: false })
  isPremium: boolean;

  @Column({ type: 'int', default: 0 })
  viewsCount: number;

  @Column({ type: 'text', nullable: true })
  moderationNote: string | null;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => BusinessImage, (image) => image.business)
  images: BusinessImage[];
}
