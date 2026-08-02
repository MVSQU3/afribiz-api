import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { BusinessCriteria } from '../businesses/businesses.service';

/**
 * Recherche enregistrée par un acheteur, qui déclenche une alerte email quand
 * de nouvelles annonces y correspondent.
 *
 * C'est le mécanisme de rétention du produit : sans lui, un acheteur qui ne
 * trouve rien aujourd'hui n'a aucune raison de revenir demain.
 */
@Entity('saved_searches')
export class SavedSearch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  /** Intitulé choisi par l'acheteur, ou dérivé des critères à la création. */
  @Column()
  label: string;

  /**
   * Critères de recherche, stockés en JSONB.
   *
   * Volontairement schéma-libre : les filtres évolueront (ville, fourchette de
   * bénéfice…) et une colonne par critère imposerait une migration à chaque
   * ajout. Les valeurs sont validées par DTO à l'écriture, jamais reprises
   * telles quelles depuis la base sans repasser par `applyCriteria`.
   */
  @Column({ type: 'jsonb' })
  criteria: BusinessCriteria;

  /**
   * Dernier envoi. Sert à la fois de borne pour « quelles annonces sont
   * nouvelles » et de garde anti-doublon entre deux passages du cron.
   * Initialisé à la création : une alerte ne notifie jamais l'existant.
   */
  @Index()
  @Column({ type: 'timestamp' })
  lastNotifiedAt: Date;

  /** Désactivée par une désinscription depuis l'email, sans supprimer la ligne. */
  @Column({ default: true })
  isActive: boolean;

  /**
   * Jeton de désinscription en un clic, présent dans chaque email. Aléatoire et
   * non devinable : il vaut authentification pour cette seule action.
   */
  @Index({ unique: true })
  @Column()
  unsubscribeToken: string;

  @CreateDateColumn()
  createdAt: Date;
}
