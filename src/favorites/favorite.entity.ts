import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Business } from '../businesses/entities/business.entity';

/**
 * Annonce mise de côté par un acheteur.
 *
 * L'unicité (utilisateur, annonce) est portée par la base plutôt que par un
 * `findOne` préalable : deux clics rapides sur le bouton favori partiraient
 * sinon en même temps et créeraient deux lignes.
 */
@Entity('favorites')
@Unique('UQ_favorites_user_business', ['userId', 'businessId'])
export class Favorite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Index()
  @Column({ type: 'uuid' })
  businessId: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @CreateDateColumn()
  createdAt: Date;
}
