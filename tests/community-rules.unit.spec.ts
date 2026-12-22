import { test, expect } from "@playwright/test";
import {
  canComment,
  canReact,
  parentCommunityNote,
  PARENT_REACTIONS,
  PARENTS_CAN_COMMENT_ON_STAFF_POSTS,
} from "../src/lib/community-rules";

/**
 * Who can comment and react in Community. Parents never comment for now; which posts
 * they can react to is PARENT_REACTIONS (Nov 28), waiting on the program director.
 * If a parent setting changes, update these tests too.
 */
test.describe("Community rules", () => {
  const studentsPost = { authorRole: "student" as const, byMyChild: false };
  const childsPost = { authorRole: "student" as const, byMyChild: true };
  const staffPost = { authorRole: "instructor" as const, byMyChild: false };
  const adminPost = { authorRole: "admin" as const, byMyChild: false };
  const mentorPost = { authorRole: "mentor" as const, byMyChild: false };

  test("parent settings: reactions on every post (Dec 11), no comments", () => {
    expect(PARENT_REACTIONS).toBe("all");
    expect(PARENTS_CAN_COMMENT_ON_STAFF_POSTS).toBe(false);
  });

  test("students, facilitators, mentors and admins can comment and react", () => {
    for (const role of ["student", "instructor", "mentor", "admin"] as const) {
      expect(canComment(role, "student")).toBe(true);
      expect(canReact(role, studentsPost, "off")).toBe(true);
    }
  });

  test("parents can't comment on any post", () => {
    for (const author of ["student", "instructor", "mentor", "admin"] as const) {
      expect(canComment("parent", author)).toBe(false);
    }
  });

  test("parent reactions: off", () => {
    for (const post of [studentsPost, childsPost, staffPost, adminPost, mentorPost]) {
      expect(canReact("parent", post, "off")).toBe(false);
    }
  });

  test("parent reactions: middle ground = their child's posts and staff posts only", () => {
    expect(canReact("parent", childsPost, "child-and-staff")).toBe(true);
    expect(canReact("parent", staffPost, "child-and-staff")).toBe(true);
    expect(canReact("parent", adminPost, "child-and-staff")).toBe(true);
    expect(canReact("parent", studentsPost, "child-and-staff")).toBe(false);
    expect(canReact("parent", mentorPost, "child-and-staff")).toBe(false);
  });

  test("parent reactions: all posts", () => {
    for (const post of [studentsPost, childsPost, staffPost, adminPost, mentorPost]) {
      expect(canReact("parent", post, "all")).toBe(true);
    }
  });

  test("the parents' note matches the setting", () => {
    expect(parentCommunityNote("off")).not.toContain("reaction");
    expect(parentCommunityNote("child-and-staff")).toContain("your child’s posts");
    expect(parentCommunityNote("all")).toContain("any post");
  });
});
