import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/user.entity';

/**
 * Jeton de réinitialisation de mot de passe, à usage unique.
 *
 * Seul le **hash SHA-256** du jeton est stocké : une fuite de la base ne permet
 * pas de prendre la main sur un compte. Le jeton en clair n'existe que dans le
 * lien envoyé par email.
 */
@Entity('password_resets')
export class PasswordReset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  /** SHA-256 hexadécimal du jeton envoyé par email. */
  @Index({ unique: true })
  @Column()
  tokenHash: string;

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  /** Horodatage d'utilisation — un jeton ne sert qu'une fois. */
  @Column({ type: 'timestamp', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
