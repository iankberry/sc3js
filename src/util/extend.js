// Lets the methods of a big class live in several files.
//
// A class such as Editor or Sim has too many methods for one file to stay readable.  The class
// itself, with its constructor and the methods everything else leans on, is in one module; each
// further group of methods is an object in a module of its own, and the class's module adds them
// with extend().
//
// A module of methods must not import the class it belongs to (the class's module imports it, and
// the two would go round in a circle): inside a method, `this` is the instance, as in any method
// written in the class body.

// Adds every method of each group to the class, as if it had been written in the class body.  Two
// methods of one name would leave only the last, silently, so that is refused.
export function extend(Class, ...groups) {
  for (const group of groups) {
    for (const [name, property] of Object.entries(Object.getOwnPropertyDescriptors(group))) {
      if (Object.prototype.hasOwnProperty.call(Class.prototype, name)) {
        throw new Error(Class.name + '.' + name + ' is written twice');
      }
      Object.defineProperty(Class.prototype, name, { ...property, enumerable: false });
    }
  }
}
