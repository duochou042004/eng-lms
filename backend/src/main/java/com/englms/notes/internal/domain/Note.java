package com.englms.notes.internal.domain;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import com.englms.shared.web.TutorPrivate;

/**
 * A tutor's private note (data-model.md §2 notes; FR-NOTE-01). Its student and its lesson link never change; the body
 * is already validated (1–10,000 characters, also a DB check). {@link #toString()} omits the body.
 */
@Entity
@Table(name = "teacher_note")
public class Note {

	@Id
	private UUID id;

	@Column(updatable = false)
	private UUID studentId;

	@Column(name = "lesson_session_id", updatable = false)
	private UUID lessonId;

	@TutorPrivate
	private String body;

	private boolean pinned;

	@Column(updatable = false)
	private Instant createdAt;

	private Instant updatedAt;

	@Column(updatable = false)
	private UUID createdBy;

	private UUID updatedBy;

	@Version
	private long version;

	protected Note() {
	}

	public Note(UUID id, UUID studentId, UUID lessonId, String body, boolean pinned, UUID actor, Instant now) {
		this.id = id;
		this.studentId = studentId;
		this.lessonId = lessonId;
		this.body = body;
		this.pinned = pinned;
		this.createdAt = now;
		this.createdBy = actor;
		this.updatedAt = now;
		this.updatedBy = actor;
	}

	/** Edit and pin/unpin; nothing is written (no version bump) when nothing changes. */
	public void edit(String newBody, boolean newPinned, UUID actor, Instant now) {
		if (newBody.equals(body) && newPinned == pinned) {
			return;
		}
		body = newBody;
		pinned = newPinned;
		updatedAt = now;
		updatedBy = actor;
	}

	public UUID id() {
		return id;
	}

	public UUID studentId() {
		return studentId;
	}

	public UUID lessonId() {
		return lessonId;
	}

	public String body() {
		return body;
	}

	public boolean pinned() {
		return pinned;
	}

	public Instant createdAt() {
		return createdAt;
	}

	public Instant updatedAt() {
		return updatedAt;
	}

	public long version() {
		return version;
	}

	@Override
	public String toString() {
		return "Note[id=" + id + "]";
	}

}
