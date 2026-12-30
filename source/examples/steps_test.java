import java.util.*;
import java.util.function.*;

public class Main {
    static int count = 0; static final int MAX = 10; private static final List<String> LOG = new ArrayList<>();
    enum Color { RED, GREEN { int k() { return 2; } }, BLUE; int k() { return 1; } }
    interface Shape { double area(); default String hi() { return "I am " + area(); } }
    record Sq(double s) implements Shape { Sq { if (s < 0) throw new IllegalArgumentException("neg"); } public double area() { return s * s; } }
    static abstract class Animal<T extends Comparable<T>> { protected T name; final int id; Animal(T n) { name = n; id = ++count; } abstract String say(); }
    static class Dog extends Animal<String> { int age; Dog(String n, int a) { super(n); this.age = a; } Dog(String n) { this(n, 1); } String say() { return name + " woof"; } }
    private static class Node { int val; Node next; Node(int v) { val = v; } }
    class Inner { int z = 3; int get() { return z; } }
    static int fact(int n) { if (n <= 1) return 1; else return n * fact(n - 1); }
    static byte small() { return 1; }
    static char ch(int i) { return (char) ('a' + i); }
    static long big(int... xs) { long t = 0; for (int x : xs) t += x; return t; }
    static <T> T first(List<T> l) { return l.isEmpty() ? null : l.get(0); }
    static Supplier<Integer> sup(int k) { return () -> k + 1; }
    static List<Integer> empty() { return new ArrayList<>(); }
    static Integer boxed() { return 5; }
    static Object any(Object o) { if (!(o instanceof String str)) return "no"; return str.length(); }
    static int find(int[] a, int k) { int lo = 0, hi = a.length - 1; while (lo <= hi) { int mid = (lo + hi) / 2; if (a[mid] == k) return mid; if (a[mid] < k) lo = mid + 1; else hi = mid - 1; } return -1; }
    static int forever() { while (true) { if (count > 0) return 7; count++; } }
    static String sw(int d) { switch (d) { case 1: case 2: return "low"; case 3: { int q = d; q++; return "t" + q; } default: break; } String r; switch (d) { case 9 -> r = "nine"; case 10 -> { r = "ten"; } default -> r = "?"; } return r; }
    static void risky(int x) throws Exception { if (x > 1) throw new Exception("bad " + x); }
    public static void main(String[] args) throws Exception {
        int x; int y = 1, z[] = {3, 1, 2}, w;
        x = 5; w = x > 3 ? 1 : 2;
        Map<String, Integer> m = new HashMap<String, Integer>(); m.put("a;{", 1);
        for (int i = 0, j = 5; i < j; i++, j--) { y += i; }
        for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) if (i == j) y++; else y--;
        outer: for (int i = 0; ; i++) { for (;;) { if (i > 2) break outer; continue outer; } }
        do { y--; } while (y > 0); do y++; while (y < 2);
        String line; int k = 0; while ((line = k < 2 ? "l" + k : null) != null) { k++; }
        Node head = new Node(1); head.next = new Node(2); head.next.next = head;
        Dog d = new Dog("Rex"); String s = d.say(); Shape sq = new Sq(2);
        try { risky(2); } catch (IllegalStateException | IllegalArgumentException e) { y = 0; } catch (Exception e) { y = 9; } finally { x++; }
        try (Scanner sc = new Scanner("5 6")) { x = sc.nextInt(); }
        int[][] g = new int[2][3]; g[1][2] = 4; List<int[]> li = new ArrayList<>(List.of(z)); Collections.sort(LOG);
        Comparator<String> cmp = (a, b) -> { int r = a.length(); return r - b.length(); }; Runnable rn = new Runnable() { public void run() { count++; } }; rn.run();
        int day = 3; String nm = switch (day) { case 1 -> "Mon"; default -> { String t = "D"; yield t + day; } };
        class Loc { int q = 1; int up() { return ++q; } } Loc loc = new Loc(); loc.up();
        char c = ch(2); boolean lt = x < y, gt = y > x; var v = new int[]{1};
        final int fin; fin = 3; ;
        System.out.println(fact(4) + find(new int[]{1, 3, 5}, 5) + "" + small() + c + big(1, 2) + first(List.of("q")) + sup(1).get() + empty() + boxed() + any("abc") + forever() + sw(2) + sw(3) + sw(9) + Color.GREEN.k() + sq.hi() + new Main().new Inner().get() + nm + fin + lt + gt + s + x + y);
        StringBuilder sb = new StringBuilder("ab"); sb.append('c'); /* } */ int last = 1; last += 4;
        Object[] o = {1, "a", null, 'c', Color.RED, sq, m, sb, rn, 2.5}; 
    }
}
